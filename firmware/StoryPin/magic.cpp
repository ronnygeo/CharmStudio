#include "chores.h"
#include "stepfx.h"
#include "zoom.h"
#include "stage.h"
#include "magic.h"
#include <LittleFS.h>
#include "src/hal/charm_hal.h"
#include "board.h"
#include "i2cwatch.h"
#include "sound.h"
#include "tapfx.h"

enum Kind { SPARKLE, BUBBLES, SNOW, NOTES, HEARTS, STARS, STORM };
static const char *const KIND[] = {"sparkle", "bubbles", "snow", "notes", "hearts", "stars", "storm"};
struct Fx { uint8_t kind; int16_t x, y; uint32_t at, len; uint8_t seed; };
struct Wisp { float x, y, vx, vy, ph; bool on; uint32_t back; };
struct Dot { int16_t x, y; uint32_t t; };

static Fx fx[5];
static Wisp wisp[3];
static Dot trail[16];
static int trailN = 0;
static bool imuOk = false, scene = false;
static volatile bool imuOn = false;
static volatile float tiltX = 0, tiltY = 0, peak = 0;   // peak: the largest |a| since the last "S"
static const int W = 466, H = 284;
static const uint16_t GOLD = 0xF656, WHITE = 0xFFFF, PINK = 0xF8B2, ICE = 0xC7FF, LILAC = 0xAD3F;

static float rnd(int i, int seed) { uint32_t h = (i * 2654435761u) ^ (seed * 40503u + 0x9E37u); h ^= h >> 13; h *= 0x5bd1e995; h ^= h >> 15; return (h & 1023) / 1023.0f; }

// GOT: a shake while the Cap spoke cut its reveal; magic is seen over a voice, never heard over it.
static void play(const char *s) { if (s && s[0] && !soundBusy() && LittleFS.exists(s)) soundPlay(s); }

static void start(uint8_t kind, int16_t x, int16_t y, uint32_t len) {
  int k = 0;
  for (int i = 1; i < 5; i++) if (fx[i].at < fx[k].at) k = i;   // the oldest slot
  fx[k] = { kind, x, y, millis(), len, (uint8_t)random(256) };
}

static void spawn(Wisp &w) {
  w.on = true; w.x = 40 + random(W - 80); w.y = 30 + random(H - 60);
  w.vx = (random(2) ? 1 : -1) * (8 + random(12)); w.vy = (random(2) ? 1 : -1) * (5 + random(8)); w.ph = random(628) / 100.0f;
}

static void imuTask(void *);

void magicBegin() {
  for (int i = 0; i < 3 && !imuOk; i++) {          // GOT: a first begin sometimes misses while the touch task holds the bus
    imuOk = halMotionBegin();
    if (!imuOk) delay(50);
  }
  for (Wisp &w : wisp) spawn(w);
  if (imuOk) xTaskCreatePinnedToCore(imuTask, "imu", 3072, nullptr, 1, nullptr, 0);
  Serial.printf("StoryPin: [magic] begin imu=%s\n", imuOk ? "ok" : "missing");
}

// Shake: three back-and-forth turns of the push left once gravity is taken out. Tilt (x, y in g) nudges the wisps.
// WHY a task: an I2C read waits on the touch task's bus lock, and in loop() it cost ~35% of the frame time.
static volatile bool want = false;
static volatile float shakeG = 0, maxD = 0;
static volatile uint32_t shakeN = 0, movedAt = 0;   // every shake, for a game (magicLoop is off then); the last move
static volatile uint32_t samples = 0, swings = 0, restarts = 0;   // for "S": how often the sensor is read, how many swings it saw

static void imuTask(void *) {
  uint32_t onAt = 0, shookAt = 0, hotAt = 0;
  int hot = 0;
  float px = 0, py = 0, pz = 0, gx = 0, gy = 0, gz = 1;   // the last push; gravity as a slow average
  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(10));
    // GOT: sleeping it on every screen change left it returning one frozen reading after some wakes.
    // It now sleeps only after 8 s unwanted (the screen dark), not for a 2 s walk-in clip.
    static uint32_t unwantedAt = 0;
    if (want) unwantedAt = 0; else if (!unwantedAt) unwantedAt = millis();
    bool w = want || (imuOn && millis() - unwantedAt < 8000);
    if (w != imuOn) { imuOn = w; onAt = millis(); halMotionOn(w);
                      Serial.printf("StoryPin: [magic] imu=%s\n", w ? "on" : "asleep"); }
    float x, y, z;
    if (i2cHold) continue;
    bool got_ = false;
    if (w) { I2cWatch w_("imu"); got_ = halMotionRead(x, y, z); }
    if (!w || !got_) { if (!w) vTaskDelay(pdMS_TO_TICKS(200)); continue; }
    float g = sqrtf(x * x + y * y + z * z);
    if (g < 0.3f) continue;                         // GOT: some reads come back all zeros (no data ready): not a reading
    // A live sensor never repeats a reading exactly for long (noise): 100 identical reads (~2 s) = frozen. Restart it.
    static float lx = 0, ly = 0, lz = 0; static int same = 0;
    if (x == lx && y == ly && z == lz) same++; else { same = 0; lx = x; ly = y; lz = z; }
    if (same >= 100) {
      same = 0; restarts++;
      halMotionRestart(); onAt = millis();
      Serial.printf("StoryPin: [magic] imu frozen: restarted n=%lu\n", (unsigned long)restarts);
      continue;
    }
    tiltX = tiltX * 0.9f + x * 0.1f; tiltY = tiltY * 0.9f + y * 0.1f;
    if (g > peak) peak = g;
    // A shake is the charm swinging back and forth. Take gravity out (a slow average), then count each time the
    // push that is left turns round while it is at least 0.9 g (measured: a shake pushes 2 to 4 g, handling under 0.5 g, rest 0.1 g). Three turns, each within 0.9 s of the last, is a
    // shake. A bump is one push and its rebound: two turns, never three. Tilting slowly is no push at all.
    // GOT: the sensor's own filter was at 1.7 Hz (LPF_MODE_0 at 62.5 Hz) and erased every shake: now 33 Hz at 250 Hz.
    samples++;
    if (millis() - onAt < 700) { gx = x; gy = y; gz = z; hot = 0; continue; }   // waking readings: settle gravity, count nothing
    gx += (x - gx) * 0.04f; gy += (y - gy) * 0.04f; gz += (z - gz) * 0.04f;
    float ax = x - gx, ay = y - gy, az = z - gz, d = sqrtf(ax * ax + ay * ay + az * az);
    if (d > maxD) maxD = d;
    if (d > 0.6f) movedAt = millis();               // v1.27: more than handling (under 0.5 g): a hold is a grip (board.cpp)
    if (d > 0.9f && (hot == 0 || millis() - hotAt > 900 || ax * px + ay * py + az * pz < 0)) {
      if (millis() - hotAt > 900) hot = 0;
      hot++; swings++; hotAt = millis(); px = ax; py = ay; pz = az;
    }
    if (hot >= 3 && millis() - shookAt > 900) { shookAt = millis(); shakeG = d; hot = 0; shakeN++; }
  }
}

static uint32_t tiltWantAt = 0;
uint32_t magicShakes() { return shakeN; }
uint32_t magicMovedAt() { return movedAt; }
bool magicHoldOk() { return millis() - movedAt >= 1000 && !soundBusy(); }   // keys.cpp: a hold counts now
void magicTestShake() { shakeN++; }
bool magicTilt(float &x, float &y) {             // WHY in a game: magicLoop is off then, so the sensor would sleep after 8 s
  tiltWantAt = millis() | 1; want = true;
  x = tiltX; y = tiltY;
  return imuOk && imuOn;
}
static void readImu(bool awake) {
  want = awake || (tiltWantAt && millis() - tiltWantAt < 600);
  if (shakeG == 0) return;
  float g = shakeG;
  shakeG = 0;
  if (!scene) return;
  bool talking = soundBusy();                     // before the swirl starts: is the narrator still reading?
  lastTouch = millis();                           // a shake is the child using it: the screen stays awake
  if (!talking) { choreMove("shake"); stageMove("shake"); }   // WHY: the job waits for its line, so the child hears what to do first
  // WHY: a step with its own show (a ball thrown, dough mixed) is the answer to the shake; a storm over it hid it.
  if (!stepfxActive()) { start(STORM, W / 2, H / 2, 1500); play("/snd/swirl.wav"); }
  Serial.printf("StoryPin: [magic] kind=shake g=%.2f step=%d\n", g, (int)stepfxActive());
  if (talking) Serial.println("StoryPin: [chore] shake while the words are read: not counted");
}

// The finger while it is down: a point every 6 px; one log line per drag.
static void readFinger() {
  static int16_t sx = -1, sy = -1;
  static bool logged = false;
  int16_t x, y;
  // Rubs come counted from the touch task. WHY zoomed too: "hold to zoom in, then rub its head" has to work.
  while (touchRub()) { Serial.println("StoryPin: [magic] kind=rub"); choreMove("rub"); stageMove("rub"); }
  if (!touchFinger(x, y) || y >= H) { sx = -1; logged = false; return; }
  if (sx < 0) { sx = x; sy = y; }
  Dot &last = trail[(trailN + 15) % 16];
  if (trailN && abs(last.x - x) + abs(last.y - y) < 6 && millis() - last.t < 300) return;
  trail[trailN % 16] = { x, y, millis() };
  trailN++;
  if (!logged && abs(x - sx) + abs(y - sy) > 24) { logged = true; Serial.printf("StoryPin: [magic] kind=trail from=%d,%d\n", sx, sy); }
}

void magicLoop(bool on) {
  static uint32_t at = 0;
  scene = on;
  readImu(on);
  if (!on) { while (touchRub()) {} return; }   // WHY v1.21: a game's swipes came back later as rubs
  readFinger();
  float dt = at ? min(0.1f, (millis() - at) / 1000.0f) : 0;
  at = millis();
  for (Wisp &w : wisp) {
    if (!w.on) { if (millis() > w.back) spawn(w); continue; }
    w.vx += tiltX * 30 * dt; w.vy += tiltY * 30 * dt;   // WHY: a gentle tilt nudges the drift, capped below
    w.vx = constrain(w.vx, -30.0f, 30.0f); w.vy = constrain(w.vy, -24.0f, 24.0f);
    w.x += w.vx * dt; w.y += w.vy * dt; w.ph += dt * 3;
    if (w.x < 14 || w.x > W - 14) { w.vx = -w.vx; w.x = constrain(w.x, 14.0f, W - 14.0f); }
    if (w.y < 14 || w.y > H - 14) { w.vy = -w.vy; w.y = constrain(w.y, 14.0f, H - 14.0f); }
  }
}

bool magicTap(int16_t x, int16_t y, JsonArray spots) {
  for (int i = 0; i < 3; i++) {
    Wisp &w = wisp[i];
    if (!w.on || abs(w.x - x) > 30 || abs(w.y - y) > 30) continue;
    w.on = false; w.back = millis() + 3000 + random(3000);
    start(SPARKLE, w.x, w.y, 900);
    play("/snd/pop.wav");
    Serial.printf("StoryPin: [magic] kind=wisp n=%d at=%d,%d\n", i, (int)w.x, (int)w.y);
    return true;
  }
  for (JsonObject s : spots) {
    int sx = (int)(s["x"] | -999) * 466 / 240, sy = (int)(s["y"] | -999) * 466 / 240;
    if ((sx - x) * (sx - x) + (sy - y) * (sy - y) > 54 * 54) continue;
    const char *k = s["fx"] | "sparkle";
    uint8_t kind = SPARKLE;
    for (uint8_t i = 0; i < 6; i++) if (!strcmp(k, KIND[i])) kind = i;
    start(kind, sx, sy, 1200);
    play(s["sound"] | "");
    Serial.printf("StoryPin: [magic] kind=spot fx=%s at=%d,%d\n", KIND[kind], sx, sy);
    return true;
  }
  return false;
}

static void note(int x, int y, uint16_t c, int a) {
  fxDisc(x, y, 4, c, a);
  for (int i = 0; i < 11; i++) { fxBlend(x + 3, y - i, c, a); fxBlend(x + 4, y - i, c, a); }
}

static void heart(int x, int y, uint16_t c, int a) { fxDisc(x - 3, y, 4, c, a); fxDisc(x + 3, y, 4, c, a); fxDisc(x, y + 4, 4, c, a); }

static void drawFx(const Fx &f) {
  float t = (millis() - f.at) / (float)f.len;
  if (t >= 1) return;
  int a = (int)(255 * (1 - t));
  switch (f.kind) {
    case SPARKLE:
      for (int i = 0; i < 10; i++) { float an = i * 0.628f + rnd(i, f.seed), d = 6 + 70 * t * (0.6f + 0.4f * rnd(i + 9, f.seed));
        fxStar(f.x + (int)(d * cosf(an)), f.y + (int)(d * sinf(an)), 4, i & 1 ? WHITE : GOLD, a); }
      break;
    case BUBBLES:
      for (int i = 0; i < 8; i++) { float r = rnd(i, f.seed);
        fxRing(f.x - 30 + (int)(60 * r + 8 * sinf(t * 12 + i)), f.y - (int)(110 * t * (0.5f + r)), 3 + (i % 4), ICE, a); }
      break;
    case SNOW:
      for (int i = 0; i < 14; i++) { float an = i * 0.449f + t * 4, d = 10 + 60 * t + 10 * rnd(i, f.seed);
        fxDisc(f.x + (int)(d * cosf(an)), f.y + (int)(d * sinf(an) * 0.7f) + (int)(30 * t), 2, WHITE, a); }
      break;
    case NOTES:
      for (int i = 0; i < 5; i++) { float r = rnd(i, f.seed);
        note(f.x - 40 + i * 20, f.y - (int)(100 * t * (0.6f + r)) + (int)(6 * sinf(t * 10 + i)), i & 1 ? GOLD : LILAC, a); }
      break;
    case HEARTS:
      for (int i = 0; i < 5; i++) { float r = rnd(i, f.seed);
        heart(f.x - 36 + i * 18, f.y - (int)(90 * t * (0.6f + r)), PINK, a); }
      break;
    case STARS:
      for (int i = 0; i < 8; i++) { float r = rnd(i, f.seed), vx = (r - 0.5f) * 120, vy = -160 - 80 * rnd(i + 5, f.seed);
        fxStar(f.x + (int)(vx * t), f.y + (int)(vy * t + 140 * t * t), 4, GOLD, a); }
      break;
    case STORM:
      for (int i = 0; i < 40; i++) { float an = i * 0.157f + t * 9 * (0.5f + rnd(i, f.seed)), d = 20 + 200 * rnd(i + 3, f.seed);
        fxStar(f.x + (int)(d * cosf(an)), f.y + (int)(d * sinf(an) * 0.6f), 3, i % 3 ? GOLD : WHITE, a); }
      break;
  }
}

void magicDraw(uint16_t *fb, int w, int h) {
  if (!scene) return;
  fxTarget(fb, w, h);
  for (const Wisp &v : wisp)
    if (v.on) { float p = 0.6f + 0.4f * sinf(v.ph); int x = (int)v.x, y = (int)v.y;
      if (fxPale(x, y)) { fxStar(x, y, 5 + (int)(4 * p), GOLD, (int)(185 * p)); fxStar(x, y, 2, GOLD, 255); }   // day: a twinkling star, no glow
      else { fxDisc(x, y, 9, GOLD, (int)(110 * p)); fxDisc(x, y, 3, WHITE, (int)(200 * p)); } }
  for (const Fx &f : fx) if (f.at) drawFx(f);
  for (int i = 0; i < 16; i++) {
    const Dot &d = trail[i];
    uint32_t age = millis() - d.t;
    if (!d.t || age > 600) continue;
    int a = 255 - (int)(age * 255 / 600);
    fxStar(d.x + (i % 3) - 1, d.y + (i % 2), 3, i & 1 ? WHITE : GOLD, a);
  }
}

void magicSleep() { halMotionSleep(); }

void magicLog() {
  static uint32_t lastAt = 0;
  uint32_t ms = millis() - lastAt; lastAt = millis();
  Serial.printf("StoryPin: [magic] imu=%d on=%d tilt=%.2f,%.2f peak=%.2fg push=%.2fg turns=%lu restarts=%lu reads=%lu in %lus wisps=", imuOk, imuOn, tiltX, tiltY, peak, maxD,
                (unsigned long)swings, (unsigned long)restarts, (unsigned long)samples, (unsigned long)(ms / 1000));
  peak = 0; maxD = 0; samples = 0; swings = 0;
  for (const Wisp &w : wisp) Serial.printf("%d,%d%s ", (int)w.x, (int)w.y, w.on ? "" : "(gone)");
  Serial.println();
}
