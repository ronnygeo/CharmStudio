// The two side buttons, read from their GPIOs (CONTRACTS §3d). Moved out of board.cpp (2026-12-01, the 300-line
// cap); board.cpp keeps the panel, the touch chip and the screen levels.
#include "board.h"
#include <Preferences.h>
#include "magic.h"
#include "blackbox.h"

// One side button read straight from its GPIO: SHORT on letting go (under 1.5 s), LONG once held 1.5 s (either
// key: settings), SLEEP once held 3 s (either key). Waking is one press (§3d). A level must hold 30 ms before it counts (debounce); every counted change is logged.
struct Key { HalKey id; int idle; bool down; uint32_t since, changed; bool fired, slept; int last, stable; uint32_t downAt; bool axp; };

// REF: CONTRACTS §3d (v1.27) — GOT (2026-12-01, the black box): on battery GPIO 3 read the big key pressed for 26 s
// with no finger on it, while the power chip (which sees the key on its own pin) never acted. So a big-key hold counts
// only when the power chip saw the press and no let-go since. Until one real press proves its edges work, GPIO 3 rules.
static bool edgesOk = false;
static uint32_t chipPressAt = 0, chipReleaseAt = 0;
static bool chipSaysDown() { return !edgesOk || chipPressAt > chipReleaseAt; }
static void pollEdges() {
  static uint32_t at = 0;
  if (millis() - at < 20) return;
  at = millis();
  if (!edgesOk) { static bool read = false; if (!read) { read = true; Preferences p; if (p.begin("pwr", true)) { edgesOk = p.getBool("edges", false); p.end(); } } }
  int e = halKeyEdges(HAL_KEY_BIG);
  if (e <= 0) return;
  uint32_t t = millis();
  bool high = halKeyDown(HAL_KEY_BIG);
  if ((e & 3) == 3) { if (high) { chipReleaseAt = t - 1; chipPressAt = t; } else { chipPressAt = t - 1; chipReleaseAt = t; } }
  else if (e & 2) chipPressAt = t; else chipReleaseAt = t;
  if ((e & 2) && !edgesOk) { edgesOk = true; Preferences p; if (p.begin("pwr", false)) { p.putBool("edges", true); p.end(); } bbNote("[key] the power chip reports the big key: its holds need it now"); }
}

// GOT (2026-12-01, the black box): pulling the USB cable made GPIO 3 (net SYS_OUT) read "pressed" for up to 27 s
// with no finger on the key, and the power chip saw no press (no 10 s off): Good night came by itself. So a key that
// reads pressed when the cable goes in or out, or within 2 s after, counts for nothing until it is let go.
static uint32_t usbEdgeAt = 0;
static Press readKey(Key &k) {
  int lv = halKeyDown(k.id);          // 1: pressed
  if (lv != k.last) { k.last = lv; k.changed = millis(); return PRESS_NONE; }
  if (millis() - k.changed < 30) return PRESS_NONE;
  if (lv != k.stable) {
    k.stable = lv;
    Serial.printf("StoryPin: [key] key=%s pressed=%d t=%lu\n", k.id == HAL_KEY_SMALL ? "small" : "big", lv != k.idle, (unsigned long)millis());
  }
  bool pressed = lv != k.idle, holds = true, sleeps = true;   // settings: either key held 1.5 s; sleep: either key, at 3 s
  if (pressed && !k.down) { k.down = true; k.since = k.downAt = millis(); k.fired = k.slept = usbEdgeAt && millis() - usbEdgeAt < 2000; }
  // v1.27: a hold counts only while the charm is still and no sound plays. GOT (2026-12-01): shaken on battery, the
  // big key read pressed for 3 s with no finger on it (the black box: Good night, gpio3=1) and it slept.
  else if (pressed && !magicHoldOk()) k.since = millis();
  else if (pressed && holds && !k.fired && millis() - k.since > 1500) { k.fired = true; return PRESS_LONG; }
  else if (pressed && sleeps && !k.slept && millis() - k.since > 3000 && (!k.axp || chipSaysDown())) { k.slept = true; return PRESS_SLEEP; }
  else if (!pressed && k.down) {
    k.down = false;
    if (millis() - k.downAt >= 1000) bbNote("[key] %s down %lums, counted %lums", k.id == HAL_KEY_SMALL ? "small" : "big", millis() - k.downAt, millis() - k.since);
    if (!k.fired && millis() - k.since <= 1500) return PRESS_SHORT;
  }
  return PRESS_NONE;
}

// The raw levels come from the board (halKeyDown: 1 is pressed, so idle is 0 for both).
static Key bootKey = {HAL_KEY_SMALL, 0, false, 0, 0, false, false, 0, 0}, powerKey = {HAL_KEY_BIG, 0, false, 0, 0, false, false, 0, 0, 0, true};

void buttonsBegin() {
  halKeysBegin();
  powerKey.last = powerKey.stable = halKeyDown(HAL_KEY_BIG);
  bootKey.last = bootKey.stable = halKeyDown(HAL_KEY_SMALL);
  // GOT: a key still held from the wake hold would open settings on every start: a press already down
  // when we begin counts for nothing until it is let go.
  for (Key *k : {&bootKey, &powerKey}) if (halKeyDown(k->id)) { k->down = true; k->fired = k->slept = true; k->since = millis(); }
  // WHY: on battery it is mostly in deep sleep, so a grown-up's both-keys hold also started it, and
  // that hold was thrown away: settings never came. Both held from a key wake: counted from the press (t=0).
  if (boardWokeByKey() && bootKey.down && powerKey.down) { bootKey.since = powerKey.since = 0; Serial.println("StoryPin: [buttonsBegin] both held from the wake"); }
  Serial.printf("StoryPin: [buttonsBegin] small=%d big=%d (pressed=1)\n", bootKey.stable, powerKey.stable);
}

// WHY: both keys down is the combo, alone until both are up; v1.27: the second any time before the first's Good night.
static bool comboOn = false, comboDone = false; static uint32_t comboStart = 0;   // for buttonsBothMs
Press buttonPoll(Button &which) {
  static bool combo = false, comboFired = false;
  static uint32_t comboAt = 0;
  if (millis() < 1000) return PRESS_NONE;          // WHY: the press that turned it on is not a command (a key down at begin waits for its release); 2.5 s felt slow
  static bool vbus = halPowerUsbNow();
  static uint32_t vbusPolled = 0;
  if (millis() - vbusPolled >= 100) {             // the cable in or out: whatever reads pressed now is not a finger
    vbusPolled = millis();
    bool v = halPowerUsbNow();
    if (v != vbus) {
      vbus = v; usbEdgeAt = millis() | 1;
      for (Key *k : {&bootKey, &powerKey}) if (k->down || halKeyDown(k->id)) { k->down = true; k->fired = k->slept = true; k->since = k->downAt = millis(); }
      bbNote("[key] usb %s: small=%d big=%d; keys down now count for nothing", v ? "in" : "out", (int)halKeyDown(HAL_KEY_SMALL), (int)halKeyDown(HAL_KEY_BIG));
    }
  }
  pollEdges();
  Press pb = readKey(bootKey), pp = readKey(powerKey);
  if (!combo && bootKey.down && powerKey.down && chipSaysDown() && labs((long)(bootKey.since - powerKey.since)) < 2900) {   // two thumbs, not quite together
    combo = true; comboFired = false; comboAt = max(bootKey.since, powerKey.since);   // from the second press
    Serial.println("StoryPin: [buttonPoll] both down");
  }
  comboOn = combo; comboDone = comboFired; comboStart = comboAt;
  if (combo) {
    bootKey.fired = bootKey.slept = powerKey.fired = powerKey.slept = true;
    if (!bootKey.down && !powerKey.down) combo = false;
    if (comboFired || !bootKey.down || !powerKey.down || millis() - comboAt < 3000) return PRESS_NONE;
    comboFired = true; which = BTN_BOOT;
    Serial.println("StoryPin: [buttonPoll] button=both press=hold");
    return PRESS_BOTH;
  }
  Press p = pb != PRESS_NONE ? pb : pp;
  which = pb != PRESS_NONE ? BTN_BOOT : BTN_POWER;
  static const char *NAME[] = {"none", "short", "long", "sleep", "both"};
  if (p != PRESS_NONE) Serial.printf("StoryPin: [buttonPoll] button=%s press=%s\n", which == BTN_POWER ? "power" : "boot", NAME[p]);
  return p;
}

uint32_t buttonsBothMs() { return comboOn && !comboDone ? millis() - comboStart : 0; }
void buttonsSwallow(bool hold) { bootKey.fired = powerKey.fired = true; if (hold) bootKey.slept = powerKey.slept = true; }
bool buttonsHeld() { return bootKey.down || powerKey.down; }
uint32_t buttonsHeldMs() {                        // one key held, how long (0: none, both, or already used)
  if (bootKey.down == powerKey.down) return 0;
  Key &k = bootKey.down ? bootKey : powerKey;
  return k.slept ? 0 : millis() - k.since;
}

bool sleepKeyDown() { pollEdges(); return halKeyDown(HAL_KEY_SMALL) || (halKeyDown(HAL_KEY_BIG) && chipSaysDown()); }
