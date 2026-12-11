#include "face.h"
#include <Preferences.h>
#include "board.h"
#include "stage.h"
#include "story.h"

extern Preferences prefs;
static int enabled = -1;                         // -1: not read from NVS yet
static bool showing = false, starved = false;    // starved: held dark for a low battery (below 10%, until 15%)
static uint32_t drawnAt = 0;
static const uint8_t FACE_BRIGHT = 12;           // of 255: the panel's own brightness register, ~5%

bool faceEnabled() { if (enabled < 0) enabled = prefs.getBool("aod", false); return enabled; }

void faceSet(bool on) {
  enabled = on;
  prefs.putBool("aod", on);
  Serial.printf("StoryPin: [face] aod=%d\n", on);
  if (dark) faceDark();                          // already dark: follow the new setting now
}

static bool batteryAllows() {
  int pct; bool usb;
  halBattery(pct, usb);
  if (usb || pct < 0) starved = false;
  else if (pct < 10) starved = true;
  else if (pct > 15) starved = false;
  return !starved;
}

// What the face says: "Door N" on a December story day, else "N sleeps", else nothing.
static void words(char *out, size_t n) {
  out[0] = 0;
  int c = stageChapter();
  const char *d = c >= 0 ? storyStr(storyChapter(c)["when"]["date"]) : "";
  if (!sleeps && strlen(d) == 10 && !strncmp(d + 5, "12-", 3)) snprintf(out, n, "Door %d", atoi(d + 8));
  else if (sleeps) snprintf(out, n, "%d sleep%s", sleeps, sleeps == 1 ? "" : "s");
}

static void star(int cx, int cy, int r, uint16_t c) {
  for (int i = -r; i <= r; i++) { gfx->drawPixel(cx + i, cy, c); gfx->drawPixel(cx, cy + i, c); }
  for (int i = -r / 2; i <= r / 2; i++) { gfx->drawPixel(cx + i, cy + i, c); gfx->drawPixel(cx + i, cy - i, c); }
}

static void draw() {
  uint32_t m = millis() / 60000;                 // the minute: a different spot every minute, 25 spots in turn
  int dx = (int)(m % 5) * 3 - 6, dy = (int)((m / 5) % 5) * 3 - 6;
  char w[24];
  words(w, sizeof w);
  gfx->fillScreen(RGB565_BLACK);
  const uint16_t GOLD = RGB565(240, 200, 110), DIM = RGB565(150, 140, 180);
  star(233 + dx, 170 + dy, 10, GOLD);
  if (w[0]) { gfx->setTextColor(DIM); gfx->setTextSize(3); gfx->setCursor(233 - (int)strlen(w) * 9 + dx, 215 + dy); gfx->print(w); }
  int pct; bool usb;
  halBattery(pct, usb);
  if (!usb && pct >= 0 && pct < 20) {            // the low mark, on the face too
    gfx->drawRoundRect(219 + dx, 270 + dy, 28, 14, 3, RGB565(230, 60, 60));
    gfx->fillRect(247 + dx, 274 + dy, 3, 6, RGB565(230, 60, 60));
  }
  static uint32_t lastMin = UINT32_MAX;
  if (m != lastMin) { lastMin = m; Serial.printf("StoryPin: [face] draw shift=%d,%d words=\"%s\"\n", dx, dy, w); }
}

void faceDark() {
  if (faceEnabled() && batteryAllows()) {
    draw(); drawnAt = millis();
    if (!showing) { showing = true; screenFace(FACE_BRIGHT); Serial.println("StoryPin: [face] on"); }
  } else {
    if (showing) Serial.printf("StoryPin: [face] off%s\n", starved ? " (battery below 10%)" : "");
    showing = false;
    screenOn(false);
  }
}

void faceLoop() {
  if (!dark) { showing = false; return; }        // woken: the stage redraws over the face
  if (!faceEnabled()) return;
  bool allowed = batteryAllows();
  if (showing != allowed) { faceDark(); return; }
  if (showing && millis() - drawnAt >= 1000) { draw(); drawnAt = millis(); }
  if (showing) delay(40);                         // between redraws the core mostly waits (idle), touch still polled
}
