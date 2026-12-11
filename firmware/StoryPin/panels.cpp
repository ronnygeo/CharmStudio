// The parent's screens, drawn with the built-in font: settings, update mode (Wi-Fi + PIN) and the
// Bluetooth pairing code.
#include "panels.h"
#include <LittleFS.h>
#include <Preferences.h>
#include "board.h"
#include "charge.h"
#include "clock.h"
#include "dayset.h"
#include "net.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "walk.h"
#include "games.h"
#include "magic.h"
#include "startover.h"
#include "blackbox.h"

extern Preferences prefs;
static const uint16_t GOLD = RGB565(240, 200, 110), DIM = RGB565(168, 159, 201), BTN = RGB565(46, 39, 80);

static void button(int x, const char *label, bool primary, int y = 345) {
  gfx->fillRoundRect(x, y, 150, 58, 16, primary ? GOLD : BTN);
  gfx->setTextColor(primary ? RGB565_BLACK : RGB565_WHITE); gfx->setTextSize(3);
  gfx->setCursor(x + 75 - (int)strlen(label) * 9, y + 18); gfx->print(label);
}

static void centre(const char *t, int y, int size, uint16_t c) {
  gfx->setTextColor(c); gfx->setTextSize(size); gfx->setCursor(233 - (int)strlen(t) * 3 * size, y); gfx->print(t);
}

// Two rows of  -  value  +, then Preview, Update and Done; the date line shows what day the charm thinks it is.
static void drawSettings() {
  gfx->fillScreen(RGB565_BLACK);
  centre("Settings", 26, 3, GOLD);
  char when[24] = "date not set";
  time_t nowT = time(nullptr);
  struct tm tmv;
  localtime_r(&nowT, &tmv);
  if (clockOk()) strftime(when, sizeof when, "%a %b %e, %H:%M", &tmv);
  gfx->fillRoundRect(98, 46, 270, 26, 10, BTN);   // the Day row: tap to set the day by hand
  char day[32];
  snprintf(day, sizeof day, "Day: %s", when);
  centre(day, 52, 2, RGB565_WHITE);
  char bat[24];
  centre(chargeText(bat, sizeof bat), 74, 2, DIM);   // the battery and whether it is charging
  const char *name[2] = {"Volume", "Bright"};
  int val[2] = {volume, bright * 100 / 250};
  for (int r = 0; r < 2; r++) {
    int y = 112 + r * 82;
    gfx->setTextColor(DIM); gfx->setTextSize(2); gfx->setCursor(197, y - 20); gfx->print(name[r]);
    gfx->fillRoundRect(70, y, 80, 60, 14, BTN); gfx->fillRoundRect(316, y, 80, 60, 14, BTN);
    gfx->setTextColor(RGB565_WHITE); gfx->setTextSize(5);
    gfx->setCursor(97, y + 12); gfx->print("-"); gfx->setCursor(343, y + 12); gfx->print("+");
    gfx->setTextSize(4); gfx->setCursor(val[r] >= 100 ? 197 : 209, y + 16); gfx->print(val[r]);
  }
  button(78, "Preview", false, 272); button(238, "Update", false, 272); button(78, "Sleep", false, 345); button(238, "Done", true, 345);
  bool on = soundMusicIsOn();                    // two pills under the buttons, inside the round edge: music, and Advanced
  gfx->fillRoundRect(124, 412, 122, 40, 14, on ? GOLD : BTN);
  gfx->setTextColor(on ? RGB565_BLACK : RGB565_WHITE); gfx->setTextSize(2);
  gfx->setCursor(on ? 137 : 131, 425); gfx->print(on ? "Music on" : "Music off");
  gfx->fillRoundRect(252, 412, 90, 40, 14, BTN);
  gfx->setTextColor(RGB565_WHITE); gfx->setCursor(273, 425); gfx->print("More");
}

// Advanced (the More pill): how easily a touch counts, and the full switch-off. WHY here: a key never switches it
// fully off any more, because from there only the big button starts it, and that confused a child.
static void offNow();
static bool advanced = false;
// "Start over" (CONTRACTS §2ac): everything as on day one (finds, pets, jobs, dishes), then a restart. Settings
// stay. v1.27: the pill opens a choice, today's story or the story from the top (startover.cpp).
static void overPill() {
  gfx->fillRoundRect(113, 334, 240, 42, 21, BTN);
  centre("Start over", 348, 2, RGB565_WHITE);
}
// REF: CONTRACTS §2aa (v1.26) — Game help: the paddle drifts to the ball by itself. Off by default (games.cpp gHelp).
static void helpPill() {
  gfx->fillRoundRect(123, 388, 220, 42, 21, gHelp ? GOLD : BTN);
  gfx->setTextColor(gHelp ? RGB565_BLACK : RGB565_WHITE); gfx->setTextSize(2);
  const char *t = gHelp ? "Game help: on" : "Game help: off";
  gfx->setCursor(233 - (int)strlen(t) * 6, 402); gfx->print(t);
}
static void drawAdvanced() {
  static const char *LV[4] = {"", "Low", "Normal", "High"};
  int lv = touchSenseLevel();
  gfx->fillScreen(RGB565_BLACK);
  centre("Advanced", 40, 3, GOLD);
  centre("Touch", 96, 2, DIM);
  gfx->fillRoundRect(70, 124, 80, 60, 14, BTN); gfx->fillRoundRect(316, 124, 80, 60, 14, BTN);
  gfx->setTextColor(RGB565_WHITE); gfx->setTextSize(5);
  gfx->setCursor(97, 136); gfx->print("-"); gfx->setCursor(343, 136); gfx->print("+");
  centre(LV[lv], 140, 4, RGB565_WHITE);
  centre("How easily taps and rubs count", 206, 2, DIM);
  button(78, "Off", false, 262); button(238, "Done", true, 262);
  overPill();
  helpPill();
}
static void advancedTap(int16_t x, int16_t y) {
  if (y >= 124 && y < 190 && (x < 190 || x > 276)) {
    touchSense(touchSenseLevel() + (x < 190 ? -1 : 1));
    prefs.putInt("touch", touchSenseLevel());
    drawAdvanced();
  } else if (y >= 256 && y < 326 && x < 233) {    // off: a parent's choice
    bbNote("[advanced] switching off");
    soundStop(); clockSave();
    gfx->fillScreen(RGB565_BLACK);
    centre("Bye bye", 190, 4, GOLD);
    centre("Press a button to start me", 250, 2, DIM);
    delay(1500);
    offNow();
  } else if (y >= 256 && y < 326) { advanced = false; drawSettings(); }
  else if (y >= 384 && y < 444) {                 // Game help on or off
    gHelp = !gHelp; prefs.putBool("help", gHelp);
    Serial.printf("StoryPin: [advanced] game help=%d\n", (int)gHelp);
    helpPill();
  }
  else if (y >= 328 && y < 384) overShow();       // v1.27: today's story, or from the top
}

static bool showSecrets = false;                 // a direct link opened on the charm, for a phone without the app

void drawUpdate() {
  gfx->fillScreen(RGB565_BLACK);
  NetState s = netState();
  if (s == NET_LINK && showSecrets) {
    centre("Direct link", 50, 3, GOLD);
    centre("Wi-Fi", 100, 2, DIM); centre(netSsid(), 122, 3, RGB565_WHITE);
    centre("Password", 168, 2, DIM); centre(netPass(), 190, 3, RGB565_WHITE);
    centre("PIN", 236, 2, DIM); centre(netPin(), 258, 4, GOLD);
    centre(netStatus(), 310, 2, DIM);
  } else if (s == NET_LINK) { centre("Connecting", 150, 4, GOLD); centre("to the app...", 200, 3, RGB565_WHITE); centre(netStatus(), 295, 2, DIM); }
  else if (s == NET_JOINING) { centre("Update", 70, 4, GOLD); centre("Joining Wi-Fi...", 190, 3, RGB565_WHITE); }
  else if (s == NET_FAILED) { centre("Update", 70, 4, GOLD); centre("Wi-Fi did not connect", 180, 2, RGB565_WHITE); centre("Tap Direct to link", 215, 2, DIM); }
  else {
    centre("Update", 60, 4, GOLD); centre("storypin.local", 120, 3, RGB565_WHITE); centre(netAddress().c_str(), 160, 2, DIM);
    centre("PIN", 200, 2, DIM); centre(netPin(), 225, 5, GOLD); centre(netStatus(), 295, 2, DIM);
  }
  button(78, "Direct", false); button(238, "Done", true);
}

void openSettings() {
  settings = true;
  advanced = false; overClose();
  Serial.println("StoryPin: [openSettings] on");
  drawSettings();
}

void openUpdate() {
  settings = false;
  updating = true;
  showSecrets = !netHomeSet();                     // no home Wi-Fi: the direct link, its secrets on screen
  Serial.printf("StoryPin: [openUpdate] home=%d\n", !showSecrets);
  netBegin();
  drawUpdate();
}

void openLink(bool secrets) {
  settings = false;
  updating = true;
  showSecrets = secrets;
  Serial.printf("StoryPin: [openLink] secrets=%s\n", secrets ? "screen" : "app");
  netLink();
  drawUpdate();
}

void closeUpdate() {
  netStop();
  updating = false;
  Serial.println("StoryPin: [closeUpdate] off");
  gfx->fillScreen(RGB565_BLACK);
  preview = false;
  storyLoad();                                    // the story files may be new
  openToday();
}

void updateTap(int16_t x, int16_t y) {
  if (y < 340 || y >= 410) return;
  if (x < 233) openLink(true); else closeUpdate();
}

void settingsMusic(bool on) {
  soundMusicOn(on);
  prefs.putBool("music", on);
  if (settings) drawSettings();
}

void settingsVolume(int v) {
  volume = constrain(v, 0, 100);
  soundVolume(volume);
  prefs.putInt("vol2", volume);
}

void settingsTap(int16_t x, int16_t y) {
  int row = y >= 95 && y < 172 ? 0 : y >= 180 && y < 262 ? 1 : -1, dir = x < 190 ? -1 : x > 276 ? 1 : 0;
  if (overOpen()) { if (!overTap(x, y)) drawAdvanced(); return; }
  if (advanced) { advancedTap(x, y); return; }
  if (y >= 408) { if (x >= 250) { advanced = true; drawAdvanced(); } else settingsMusic(!soundMusicIsOn()); return; }   // the Music pill, and More
  if (y < 80 && y >= 40) { openDaySet(true); return; }          // the Day row
  if (y >= 268) {                                 // Preview, Update or Done: save either way
    prefs.putInt("vol2", volume); prefs.putInt("bri", bright);
    settings = false;
    if (y < 338 && x >= 233) { openUpdate(); return; }
    if (y < 338) { gfx->fillScreen(RGB565_BLACK); retell = false; previewNext(); return; }
    if (x < 233) { goodNight(0, false); return; }   // a tap: never the hold-to-switch-off path
    Serial.printf("StoryPin: [settingsTap] saved volume=%d bright=%d\n", volume, bright);
    gfx->fillScreen(RGB565_BLACK);
    if (preview) { preview = false; Serial.println("StoryPin: [settingsTap] preview off"); openToday(); return; }   // v1.21: Done ends a walk-through
    stageRedraw();
    return;
  }
  if (row < 0 || dir == 0) return;
  if (row == 0) {
    volume = constrain(volume + dir * 10, 30, 100);
    soundVolume(volume);
    const char *v = storyStr(storyBanner()["voice"]);
    if (v[0] && LittleFS.exists(v)) soundPlay(v);  // a sample at the new level
  } else { bright = constrain(bright + dir * 25, 50, 250); screenBright(bright); }
  drawSettings();
}

// LE Secure Connections, DisplayOnly: the phone asks for the code shown here.
void drawPairing(uint32_t code) {
  char t[8];
  snprintf(t, sizeof t, "%06lu", (unsigned long)code);
  gfx->fillScreen(RGB565_BLACK);
  centre("Bluetooth", 90, 3, GOLD);
  centre("Pairing code", 150, 2, DIM);
  centre(t, 200, 6, GOLD);
  centre("Type it on the phone", 300, 2, RGB565_WHITE);
}

// Sleep: "Good night" for a second, the date saved, then deep sleep once the keys are let go (a held key would
// wake it at once). Either side button wakes it to the banner. Either key held 3 s: "Good night".
// REF: CONTRACTS §3d (v1.26) — off is a deep sleep only a 2 s hold of EITHER key ends (boardOff). WHY: from the
// power chip's off only the big key starts it, and people hold the small one. GOT: v1.18's deep-sleep off woke by
// itself; the big key's line is held low in sleep since 2026-11-27. The chip's off stays for an empty battery.
static void offNow() {
  if (boardOff()) return;                         // never returns when it sleeps
  halPowerOff();                                     // keys never settled: the power chip's off (big key 2 s)
}
void goodNight(uint32_t wakeAfterS, bool held) {
  Serial.println("StoryPin: [goodNight] sleeping");
  if (updating) { netStop(); updating = false; }
  settings = false;
  soundStop();
  gfx->fillScreen(RGB565_BLACK);
  centre("Good night", 190, 4, GOLD);
  centre("Press a button to wake me", 250, 2, DIM);
  clockSave();
  bbNote("[goodNight] held=%d small=%d big=%d still=%lums", (int)held, (int)halKeyDown(HAL_KEY_SMALL), (int)halKeyDown(HAL_KEY_BIG), millis() - magicMovedAt());
  // REF: CONTRACTS §3d (v1.27) — Good night is the one hold: it waits for the keys to be let go, then sleeps. The 7 s
  // "Bye bye" tier is gone (the same sleep, nearer the power chip's 10 s off; 2026-12-01).
  uint32_t t0 = millis();
  if (held && sleepKeyDown()) centre("Let go of the button", 300, 2, DIM);
  while (sleepKeyDown() && millis() - t0 < (held ? 15000u : 10000u)) delay(20);
  if (millis() - t0 < 1000) delay(1000 - (millis() - t0));
  if (boardSleep(wakeAfterS)) return;
  dark = true;                                     // keys never settled: stay up, dark (degrade, never loop)
  screenOn(false);
  lastTouch = millis();
}
