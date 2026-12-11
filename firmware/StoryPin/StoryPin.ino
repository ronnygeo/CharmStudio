// StoryPin v2 on the Waveshare ESP32-S3-Touch-AMOLED-1.75C: a generic story runtime. The story is data,
// /story.json (apps/CONTRACTS.md §2): chapters opened by date, by an earlier find or by an event from the
// phone, the home world with its places and surprises, the banner and the countdown.
//   stage.cpp  the modes (banner, home, hunt, found, done) and taps;  home.cpp  the home world
//   story.cpp  /story.json and what has been found or unlocked (NVS);  panels.cpp  settings, update, pairing
//   ble.cpp    the BLE service (§3);  link.cpp  its commands and status;  net.cpp  Wi-Fi update mode
//   Side buttons: power = the magic button, BOOT = back; either wakes the screen, a 1.5 s BOOT hold opens settings,
//   holds are BOOT only: 3 s sleeps (deep sleep), 6 s switches off on release; PWR has no holds. Idle 2 minutes: the screen goes dark (BLE advertises every 1 s
//   then; a bonded phone connecting wakes it).
// The clock is set over USB by install.sh ("T<utc>,<offset>"), by push.py, or by the phone ("time").
#include <LittleFS.h>
#include <Preferences.h>
#include <esp_ota_ops.h>
#include "ble.h"
#include "board.h"
#include "caption.h"
#include "charge.h"
#include "clock.h"
#include "dayset.h"
#include "link.h"
#include "chores.h"
#include "pets.h"
#include "magic.h"
#include "zoom.h"
#include "cues.h"
#include "now.h"
#include "face.h"
#include "door.h"
#include "games.h"
#include "cook.h"
#include "acts.h"
#include "findfx.h"
#include "unpack.h"
#include "boottrace.h"
#include "net.h"
#include "panels.h"
#include "sound.h"
#include "spv.h"
#include "stage.h"
#include "story.h"
#include "serialcmd.h"
#include "blackbox.h"

Preferences prefs;
// REF: CONTRACTS §3c (v1.26) — untouched a minute, the screen dims; two minutes, it sleeps (deep sleep on battery,
// screen off on USB). A line being read counts as busy. WHY (2026-12-01): 60 s dim, 120 s sleep, as asked after use.
static const uint32_t DIM_MS = 60000, IDLE_MS = 120000, IDLE_PARENT_MS = 120000;
uint32_t napMs = 120000, napWakeS = 0;     // REF: CONTRACTS §3c (v1.26): dark and on battery at 2 min: deep sleep


// REF: CONTRACTS §2l "A tap is for the picture they saw" — a tap counts only on the screen it landed on.
// GOT: the loop can stall for seconds loading a place; every tap made meanwhile was replayed on the next screen.
static const uint32_t TAP_OLD_MS = 900, TAP_SETTLE_MS = 300;   // WHY v1.21: a tap during a picture load was lost
static uint32_t screenAt = 0;
static void tapScreen() {                         // notes when the screen became another one
  static uint32_t was = 0;
  if (mode == REACT) return;                      // a walk or a surprise playing: what it lands on decides
  uint32_t s = ((uint32_t)mode << 20) ^ ((uint32_t)cur << 12) ^ ((uint32_t)place << 4) ^ (settings << 3) ^ (updating << 2) ^ (daySetting << 1) ^ (doorShowing ? 1 : 0);
  if (s != was) { was = s; screenAt = millis(); }
}
static const char *tapDrop(uint32_t at) {
  if (millis() - at > TAP_OLD_MS) return "drop=old";
  if ((int32_t)(at - screenAt) < (int32_t)TAP_SETTLE_MS) return "drop=new-screen";
  return nullptr;
}

static uint32_t inputs = 0;                       // touches and presses since it started (napCheck: was it only a bump?)
// Taps come from board.cpp's touch task, one per finger landing. A touch on a dark screen only wakes it.
static void pollTouch() {
  static uint32_t wokeAt = 0, contact = 0;
  uint32_t c = touchLast();
  if (c != contact) {
    contact = c; inputs++;
    if (dark) { wakeScreen(true); wokeAt = millis(); }
    lastTouch = millis();
  }
  int16_t x, y;
  uint32_t at;
  tapScreen();
  while (touchTap(x, y, at)) {
    const char *drop = millis() - wokeAt < 600 || linkPairing() ? "wake" : tapDrop(at);   // the touch that woke it is not a tap
    Serial.printf("StoryPin: [tap] x=%d y=%d age=%lu %s\n", x, y, (unsigned long)(millis() - at), drop ? drop : "ok");
    if (drop) continue;
    if (daySetting) daySetTap(x, y); else if (updating) updateTap(x, y); else if (settings) settingsTap(x, y); else stageTap(x, y);
    tapScreen();
  }
}

// One button held: from 1 s a ring fills under the words, full at 3 s ("Good night"). Let go early: it goes away.
static void sleepRing() {
  static bool drawn = false;
  uint32_t held = buttonsHeldMs(), both = buttonsBothMs();
  bool panel = settings || updating || daySetting;   // WHY v1.21: redrawing the story here put its words over Settings
  if (dark || panel || (held < 1000 && both < 300)) { if (drawn) { drawn = false; if (!dark && !panel) stageRedraw(); } return; }
  drawn = true;
  float f = both ? min(1.0f, both / 3000.0f) : min(1.0f, (held - 1000) / 2000.0f);
  const uint16_t GOLD = both ? RGB565(255, 255, 255) : RGB565(255, 214, 90);   // white: both keys, on the way to settings
  gfx->fillCircle(233, 424, 26, RGB565(20, 16, 40));
  for (int k = 0; k < 40; k++) { float a = -1.5708f + k * 0.15708f; uint16_t c = k < f * 40 ? GOLD : RGB565(70, 64, 100); gfx->fillCircle(233 + (int)(20 * cosf(a)), 424 + (int)(20 * sinf(a)), 3, c); }
  gfx->fillCircle(233, 424, 9, GOLD); gfx->fillCircle(237, 420, 8, RGB565(20, 16, 40));   // a little moon
}

// Side buttons: a press wakes the screen or does the magic; either one held 1.5 s opens settings (board.h).
static void pollButtons() {
  Button which;
  Press p = buttonPoll(which);
  // REF: CONTRACTS §3d — a dark screen wakes the moment a button goes down; that press does no magic or back. v1.27:
  // held on, it reaches Good night at 3 s (a hold means off), so the power chip's 10 s off is never the first answer.
  if (dark && buttonsHeld() && !linkPairing()) {
    dark = false; screenOn(true); lastTouch = millis(); inputs++;
    buttonsSwallow(false);                        // v1.27: held on, it still reaches Good night at 3 s
    Serial.println("StoryPin: [buttons] woke the screen");
    if (settings || updating || daySetting) return;
    if (preview) stageRedraw(); else banner();
    return;
  }
  sleepRing();
  if (p == PRESS_NONE) return;
  inputs++;
  bool woke = dark;
  if (dark) { dark = false; screenOn(true); }
  lastTouch = millis();
  if (linkPairing()) return;
  if (daySetting) {                               // big: next day, small: before, hold small: Done, both: cancel
    if (p == PRESS_BOTH) daySetClose(false);
    else if (p == PRESS_LONG) { buttonsSwallow(); daySetClose(true); }
    else if (p == PRESS_SHORT) daySetStep(which == BTN_POWER ? 1 : -1);
    return;
  }
  // REF: CONTRACTS §3d — settings are the grown-up's: both buttons held 3 s. WHY: one held button is a child's
  // move (children find settings by accident); two at once is not (NN/g: under 8, two-handed coordination is limited).
  // The day is set from the settings' Day row.
  if (p == PRESS_BOTH) { if (!updating && !settings) openSettings(); return; }
  if (p == PRESS_SLEEP) { goodNight(); return; }   // either key held 3 s
  if (p == PRESS_LONG) return;                     // one key held: nothing until 3 s (sleep)
  if (settings || updating) return;
  if (woke) { if (preview) stageRedraw(); else banner(); return; }
  if (which == BTN_BOOT) stageBack(); else stageAction();   // BOOT: back; power: the magic button
}

// The battery (power.cpp): below 20% a dimmer screen and a "please charge" line; at 3% the date is saved and the
// power chip switches everything off. On USB both clear.
static void pollPower() {
  PowerLevel l = halPowerPoll(!dark);
  if (l == POWER_EMPTY) {
    clockSave();
    if (dark) screenOn(true);
    say(TIRED_WORDS);
    delay(3000);
    halPowerOff();
    return;
  }
  bool low = l == POWER_LOW;
  if (low == tired) return;
  tired = low;
  screenDim(low);
  if (low && !dark && !settings && !updating && !linkPairing()) say(TIRED_WORDS);
}

// WHY: brownout restarts in a row on battery mean the cell cannot carry start-up; RTC memory survives them.
RTC_NOINIT_ATTR static uint32_t brownouts;

// Too weak to start (under 3.5 V, or 4 brownouts in a row, on battery): say so, then switch off cleanly. v1.27: a
// brownout with a good cell runs on, gentler (setup caps volume and brightness); it never sleeps (it looked "off").
static void startOrRest() {
  uint32_t n = esp_reset_reason() == ESP_RST_BROWNOUT ? (brownouts < 100 ? brownouts + 1 : 1) : 0;
  brownouts = n; if (n) bbNote("[setup] brownout n=%lu", (unsigned long)n);
  bool weak = halPowerTooLowToStart();
  if (!weak && n < 4) return;
  int pct; bool usb;
  halBattery(pct, usb);
  if (usb) return;                                // on USB the cell is not carrying the load
  Serial.printf("StoryPin: [setup] tired-star off low=%d brownouts=%lu\n", weak, (unsigned long)n);
  brownouts = 0;
  say(TIRED_WORDS);
  screenRamp(60);
  delay(3000);
  clockSave();
  halPowerOff();
}

void setup() {
  Serial.setTxBufferSize(4096);
  Serial.begin(115200);
  Serial.setTimeout(50);
  // GOT (2026-11-26): an unread USB log made each line wait up to 2 s (black start-up, taps piled up): never wait.
  Serial.setTxTimeoutMs(0);
  bootMark("setup");
  if (!boardBegin()) return;
  bootMark("board");
  prefs.begin("story", false);
  clockBegin();
  if (!spvBegin() || !captionBegin()) { screenRamp(120); gfx->setTextColor(RGB565_WHITE); gfx->setCursor(120, 220); gfx->print("Memory problem"); return; }
  if (!halPowerReady()) { delay(200); halPowerBegin(); Serial.printf("StoryPin: [power] late try ok=%d\n", (int)halPowerReady()); }
  startOrRest();                                   // before the amp, the radio and full brightness
  bool fs = LittleFS.begin(false);
  bootMark("fs");
  delay(30);
  bootMark("sound-begin");
  soundBegin();                                    // the amp, then the screen, then the radio: one load at a time
  volume = prefs.getInt("vol2", 100); bright = prefs.getInt("bri", 170);
  if (brownouts) { volume = min(volume, 60); bright = min(bright, 110); bbNote("[setup] after a brownout: volume=%d bright=%d", volume, bright); }
  gHelp = prefs.getBool("help", false);          // Settings > More > Game help (games.h)
  touchSense(prefs.getInt("touch", 2));
  soundVolume(volume);
  soundMusicOn(prefs.getBool("music", true));
  delay(30);
  bootMark("sound-done");
  screenRamp(bright);
  bootMark("bright");
  magicBegin();
  bootMark("imu");
  delay(30);
  bleBegin();
  bootMark("ble");
  if (!fs || !storyLoad()) say("The story is not on me yet. Ask a grown-up!");
  else banner();
  static const char *const SMALL[] = {"/snd/tap1.wav", "/snd/tap2.wav", "/snd/shing.wav", "/snd/pop.wav", "/snd/swirl.wav", "/snd/bubbles.wav"};
  for (const char *p : SMALL) unpackPin(p);         // used everywhere: never unpacked at play time
  bootMark("banner");
  lastTouch = millis();
  Serial.printf("StoryPin: [setup] fs=%d story=%d heap=%u psram=%u\n", fs, storyOk(), (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL),
                (unsigned)ESP.getFreePsram());
}

// What each part of a loop pass costs (µs, the worst and the sum since the last "S"), to find frame-rate thieves.
static const char *const PART[] = {"touch", "buttons", "link", "cue", "power", "charge", "magic", "music"};
static uint32_t partMax[8], partSum[8];
#define TIMED(i, stmt) do { uint32_t t_ = micros(); stmt; t_ = micros() - t_; partSum[i] += t_; if (t_ > partMax[i]) partMax[i] = t_; } while (0)
void loopLog() {
  Serial.print("StoryPin: [loop] worst/total ms");
  for (int i = 0; i < 8; i++) { Serial.printf(" %s=%.1f/%.0f", PART[i], partMax[i] / 1000.0f, partSum[i] / 1000.0f); partMax[i] = partSum[i] = 0; }
  Serial.println();
}

// Deep sleep by itself (§3c): only from dark, on battery, with no phone linked and nothing in progress.
// The always-on face is the parent's choice to stay lit, so it holds the charm awake until its own battery rule ends it.
static void napCheck() {
  static uint32_t polled = 0;
  // WHY: one press wakes it now, so a bump in a bag does too. Woken by a key and never touched: asleep again in a minute.
  bool bump = boardWokeByKey() && !inputs;
  if (!dark || millis() - lastTouch < (bump ? 60000 : napMs) || millis() - polled < 5000u) return;
  polled = millis();
  int pct; bool usb;
  halBattery(pct, usb);
  // WHY the phone holds it awake 20 min at most: the app can stay connected in the background, and then it never slept.
  bool phone = bleLinked() && millis() - lastTouch < 1200000;
  const char *why = usb ? "usb" : updating ? "update" : linkPairing() ? "pairing" : phone ? "phone linked" : soundBusy() ? "sound" : (faceEnabled() && pct >= 10) ? "always-on face" : nullptr;
  if (why) { Serial.printf("StoryPin: [nap] skipped=%s\n", why); return; }
  bbNote("[nap] idle=%lus bat=%d: deep sleep", (unsigned long)((millis() - lastTouch) / 1000), pct);
  clockSave();
  if (!boardSleep(napWakeS)) Serial.println("StoryPin: [nap] keys busy: staying up");   // degrade: try again in 30 s
}

void loop() {
  serialClock();
  TIMED(0, pollTouch());
  TIMED(1, pollButtons());
  TIMED(2, linkLoop());
  static uint32_t checked = 0;                    // midnight while awake: move on to the new day
  if (!dark && !preview && !settings && !updating && !linkPairing() && millis() - checked > 30000) {
    checked = millis();
    if (storyOk() && stageDayChanged()) openToday();
  }
  static uint32_t savedAt = 0;
  static bool valid = false;
  if (!valid && millis() > 15000) { valid = true; esp_ota_mark_app_valid_cancel_rollback(); Serial.println("StoryPin: [loop] firmware=kept"); }
  if (millis() - savedAt > 600000) { savedAt = millis(); clockSave(); }
  TIMED(3, cueLoop());
  doorLoop(dark);
  nowLoop();
  TIMED(4, pollPower());
  TIMED(5, chargeLoop(!dark));
  soundMusicHold(dark || settings || updating || daySetting || linkPairing());   // CONTRACTS §2b: no music then
  zoomLoop();
  TIMED(6, magicLoop(!dark && !settings && !updating && !daySetting && !linkPairing() && (mode == HUNT || mode == WAIT || mode == DONE) && !gameOn()));
  findLoop();
  TIMED(7, { const char *track = stageMusic(); if (track) soundMusic(track); });
  // WHY: a line being read is not idleness; the minute starts when the narrator stops.
  if (!dark && soundBusy() && millis() - lastTouch > DIM_MS - 5000) lastTouch = millis() - (DIM_MS - 5000);
  screenIdleDim(!dark && !settings && !updating && !daySetting && !linkPairing() && millis() - lastTouch > DIM_MS);
  if (!dark && millis() - lastTouch > ((settings || daySetting || linkPairing()) ? IDLE_PARENT_MS : IDLE_MS)) { clockSave(); dark = true; Serial.println("StoryPin: [loop] idle=dark"); faceDark(); }
  faceLoop();
  napCheck();
  if (updating) {                                 // Wi-Fi work; the screen stays on while home Wi-Fi is open
    netLoop();
    if (netState() != NET_LINK) lastTouch = millis();
    else if (netLastRequest() > lastTouch) lastTouch = netLastRequest();   // the direct link: awake while in use
    if (netState() == NET_LINK && (dark || netIdle())) {                  // closes itself (CONTRACTS §3a)
      Serial.printf("StoryPin: [loop] link=closed reason=%s\n", dark ? "dark" : "idle");
      closeUpdate();
      return;
    }
    if (netChanged() && !linkPairing()) drawUpdate();
    delay(2);
    return;
  }
  if (linkPairing() || daySetting) { delay(5); return; }
  stageFrame();
}
