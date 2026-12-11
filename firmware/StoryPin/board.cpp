// Board services on top of the hardware contract (src/hal/charm_hal.h): start-up, the touch task (taps, rubs,
// the finger) and the screen's brightness levels. No pins here: those live in src/boards/.
#include "board.h"
#include <esp_sleep.h>
#include "boottrace.h"
#include "magic.h"
#include "i2cwatch.h"
#include "board_in.h"

Arduino_GFX *gfx = nullptr;
static bool touchOk = false;
volatile bool i2cHold = false;                    // charm_hal.h: a long bus job holds touch and motion reads
// WHY: a firmware sent over Wi-Fi is only on trial until StoryPin.ino's loop() has run 15 s and keeps it;
// one that crashes or hangs before that is undone by the bootloader, back to the firmware before it.
extern "C" bool verifyRollbackLater() { return true; }

static bool dimmed = false;          // low battery: half brightness (power.cpp)
static uint8_t BRIGHT = 170;         // of 255: bright enough indoors, kind to a battery

struct Tap { int16_t x, y; uint32_t at; };
static QueueHandle_t taps = nullptr;
static volatile uint32_t lastContact = 0;
static volatile int16_t dragX = -1, dragY = -1;   // the finger now, while it is down (spell trails)
static void touchTask(void *);

static const char *resetName(esp_reset_reason_t r) {
  switch (r) {
    case ESP_RST_POWERON: return "power-on"; case ESP_RST_EXT: return "pin"; case ESP_RST_SW: return "software";
    case ESP_RST_PANIC: return "panic"; case ESP_RST_INT_WDT: case ESP_RST_TASK_WDT: case ESP_RST_WDT: return "watchdog";
    case ESP_RST_DEEPSLEEP: return "deep-sleep"; case ESP_RST_BROWNOUT: return "brownout"; case ESP_RST_USB: return "usb";
    default: return "other";
  }
}

// The first thing on the glass, well before the story is read: a star, so a press is answered at once.
static const uint8_t HELLO = 50;                  // dim: the brownout check and the full ramp come later (setup)
static void hello() {
  const uint16_t GOLD = RGB565(255, 214, 90), PALE = RGB565(255, 246, 208);
  // WHY a canvas: shapes drawn straight to the panel go a line at a time; one picture goes in one push.
  const int W = 180, H = 170, cx = W / 2, cy = 64;
  Arduino_Canvas c(W, H, nullptr);
  if (!c.begin(GFX_SKIP_OUTPUT_BEGIN)) { halScreenBrightness(HELLO); return; }
  c.fillScreen(RGB565_BLACK);
  c.fillTriangle(cx, cy - 62, cx - 15, cy, cx + 15, cy, GOLD); c.fillTriangle(cx, cy + 62, cx - 15, cy, cx + 15, cy, GOLD);
  c.fillTriangle(cx - 62, cy, cx, cy - 15, cx, cy + 15, GOLD); c.fillTriangle(cx + 62, cy, cx, cy - 15, cx, cy + 15, GOLD);
  c.fillCircle(cx, cy, 13, PALE);
  c.setTextColor(PALE); c.setTextSize(3); c.setCursor(cx - 9 * 9, 142); c.print("Waking up");
  gfx->draw16bitRGBBitmap(233 - W / 2, 150, c.getFramebuffer(), W, H);
  halScreenBrightness(HELLO);
}

// The power chip first (I2C only, no load), then the panel dark, so start-up draws its current in steps.
bool boardBegin() {
  noteWake();
  if (sleepRecheckDue()) sleepAgain();             // a quiet look after a phantom-high sleep: nothing shown, nothing noted
  halBegin();
  bool powerOk = halPowerBegin();                  // keys, charger, gauge
  HalWake why = halWakeCause();
  halPowerStartLine(resetName(esp_reset_reason()), why == HAL_WAKE_SMALL_KEY ? "boot-key" : why == HAL_WAKE_BIG_KEY ? "power-key"
                    : why == HAL_WAKE_TIMER ? "timer" : "none");
  // REF: CONTRACTS §3d — off by hand, then the charger started it: stay asleep and charge; a press starts it.
  if (halPowerStartedByCharger() && esp_reset_reason() == ESP_RST_POWERON) {
    Serial.println("StoryPin: [wake] started by the charger after a hand power-off: sleeping while it charges");
    sleepAgain();
  }
  buttonsBegin();
  gfx = halScreen();
  if (!halScreenBegin()) {
    Serial.println("StoryPin: [boardBegin] display=failed");
    return false;
  }
  gfx->fillScreen(RGB565_BLACK);
  delay(20);
  hello();                                         // dim; setup() ramps to full after the brownout check
  bootMark("hello");
  touchOk = halCaps().touch && halTouchBegin();
  if (touchOk) {
    taps = xQueueCreate(8, sizeof(Tap));
    // WHY priority 2, under the sound task (3): a touch read that stalls (~1 s after a deep sleep) spins on
    // core 0 and at 4 it starved the speaker for that second.
    xTaskCreatePinnedToCore(touchTask, "touch", 4096, nullptr, 2, nullptr, 0);
  }
  Serial.printf("StoryPin: [boardBegin] board=%s display=ok touch=%s power=%s\n", halCaps().name, touchOk ? "ok" : "missing", powerOk ? "ok" : "missing");
  return true;
}

// WHY a task: drawing a video frame blocks the main loop for longer than a quick tap lasts, and the
// CST9217 only says a finger is there while it is. This reads it every 8 ms, whatever the loop is doing.

volatile bool touchGo = false;
// How easily a touch counts (Advanced settings): 1 low, 2 normal, 3 high. A rub is counted here, not in the main
// loop, so a busy picture never misses one: the first after a short slide, then one more per stroke for as long
// as the finger stays down (petting back and forth). LIFT: how long with no contact before the next tap may land.
static volatile uint8_t sense = 2;
static volatile uint16_t rubMade = 0;
static uint16_t rubTaken = 0;
static const int RUB_FIRST[4] = {0, 36, 24, 14}, RUB_NEXT[4] = {0, 130, 90, 56}, LIFT_MS[4] = {0, 90, 70, 55};
void touchSense(int level) { sense = constrain(level, 1, 3); Serial.printf("StoryPin: [touch] sense=%d\n", (int)sense); }
int touchSenseLevel() { return sense; }
bool touchRub() { if (rubTaken == rubMade) return false; rubTaken++; return true; }

// WHY a gap: a light press can flicker off and on; that is one tap, not two (a child's fastest is ~6 a second).
static const uint32_t TAP_GAP_MS = 140;
static void tapPush(int16_t x, int16_t y) {
  static uint32_t last = 0;
  uint32_t now = millis();
  if (last && now - last < TAP_GAP_MS) return;
  last = now;
  Tap t = { x, y, now };
  xQueueSend(taps, &t, 0);
}
void touchInject(int16_t x, int16_t y) { Tap t = { x, y, millis() }; if (taps) xQueueSend(taps, &t, 0); }   // tests: a tap through the real queue

static void touchTask(void *) {
  // WHY: after a deep sleep the touch chip answers late and a read holds the I2C bus ~2 s, which held the
  // banner's first frame and voice back ~4.4 s every morning. The first read waits for the first frame (or 4 s).
  while (!touchGo && millis() < 4000) vTaskDelay(pdMS_TO_TICKS(20));
  vTaskDelay(pdMS_TO_TICKS(1500));                  // and the banner's voice is under way before the slow first read
  bootMark("touch-start");
  bool down = false;
  uint32_t seen = 0;
  int16_t xs[5], ys[5];
  int ax = 0, ay = 0, travel = 0, strokes = 0, fingers = 0;
  for (;;) {
    if (i2cHold) { vTaskDelay(pdMS_TO_TICKS(8)); continue; }
    uint32_t g0 = millis();
    int n;
    { I2cWatch w_("touch"); n = halTouchRead(xs, ys, 2); }
    bootSlow("touch", millis() - g0);
    if (n) {
      seen = lastContact = millis();
      // p: the finger being followed (nearest to where it was); q: the other one, when two are down
      int p = n > 1 && down && abs(xs[1] - dragX) + abs(ys[1] - dragY) < abs(xs[0] - dragX) + abs(ys[0] - dragY) ? 1 : 0;
      if (!down) { down = true; tapPush(xs[0], ys[0]); travel = strokes = 0; }   // the tap, on contact
      else if (n > fingers) { p = n - 1 - p; tapPush(xs[p], ys[p]); }             // WHY: a thumb resting on the glass hid every tap
      if (n != fingers) { ax = xs[p]; ay = ys[p]; }                              // a finger came or went: no jump counted as a rub
      fingers = n;
      dragX = xs[p]; dragY = ys[p];
      if (ys[p] < 284) {                            // the picture band: how far the finger has slid (8 px steps: a still finger adds nothing)
        int d = abs(xs[p] - ax) + abs(ys[p] - ay);
        if (d >= 8) { travel += d; ax = xs[p]; ay = ys[p]; }
        if (travel >= (strokes ? RUB_NEXT : RUB_FIRST)[sense]) { travel = 0; strokes++; rubMade++; }
      }
    } else if (down && millis() - seen >= (uint32_t)LIFT_MS[sense]) { down = false; fingers = 0; dragX = -1; }   // lifted: ready for the next
    vTaskDelay(pdMS_TO_TICKS(8));
  }
}

bool touchTap(int16_t &x, int16_t &y, uint32_t &at) {
  Tap t;
  if (!taps || !xQueueReceive(taps, &t, 0)) return false;
  x = t.x;
  y = t.y;
  at = t.at;
  return true;
}

uint32_t touchLast() { return lastContact; }

bool touchFinger(int16_t &x, int16_t &y) { x = dragX; y = dragY; return x >= 0; }

static bool idleDim = false;             // v1.26: a minute untouched, the screen dims to a quarter
static uint8_t level() { uint8_t b = dimmed ? BRIGHT / 2 : BRIGHT; return idleDim ? max(8, b / 4) : b; }
void screenIdleDim(bool on) {
  if (idleDim == on) return;
  idleDim = on;
  halScreenBrightness(level());
  Serial.printf("StoryPin: [screen] idle dim=%d\n", (int)on);
}
void screenBright(uint8_t level_) {
  BRIGHT = level_;
  halScreenBrightness(level());
}

void screenDim(bool half) {
  if (dimmed == half) return;
  dimmed = half;
  halScreenBrightness(level());
}

void screenRamp(uint8_t level) {
  BRIGHT = level;
  uint8_t to = dimmed ? BRIGHT / 2 : BRIGHT;
  for (int i = 1; i <= 8; i++) { halScreenBrightness(max((int)(to * i / 8), (int)min(to, HELLO))); delay(25); }   // never below the hello star: no dip
}

void screenFace(uint8_t level) { halScreenPower(true); halScreenBrightness(level); }   // §3b: the face, its own level

void screenOn(bool on) {
  if (on) { halScreenPower(true); halScreenBrightness(level()); }
  else { halScreenBrightness(0); halScreenPower(false); }
}

void boardTouchSleep() { if (touchOk) halTouchSleep(); }
void screenSleep() { halScreenSleep(); }
