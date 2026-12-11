#include "dayset.h"
#include <sys/time.h>
#include "board.h"
#include "clock.h"
#include "panels.h"
#include "stage.h"
#include "story.h"
#include "pin.h"

bool daySetting = false;
static bool fromSet = false;        // opened from Settings: cancel returns there
static time_t pick = 0;
static const uint16_t GOLD = RGB565(240, 200, 110), DIM = RGB565(168, 159, 201), BTN = RGB565(46, 39, 80);

static void centre(const char *t, int y, int size, uint16_t c) {
  gfx->setTextColor(c); gfx->setTextSize(size); gfx->setCursor(233 - (int)strlen(t) * 3 * size, y); gfx->print(t);
}

// What that day opens. WHY: storyToday() reads the clock, so it is moved there and straight back.
static void opens(char *out, size_t n) {
  struct timeval real;
  gettimeofday(&real, nullptr);
  struct timeval tv = { pick, 0 };
  settimeofday(&tv, nullptr);
  int i = storyToday(), s = i < 0 ? storySleeps() : 0;
  settimeofday(&real, nullptr);
  if (i >= 0) snprintf(out, n, "%s", storyStr(storyChapter(i)["title"]));
  else if (s) snprintf(out, n, "Home: %d sleeps", s);
  else strlcpy(out, "Home", n);
}

static void draw() {
  gfx->fillScreen(RGB565_BLACK);
  centre("Set the day", 60, 3, GOLD);
  struct tm t;
  localtime_r(&pick, &t);
  char d[24], o[48];
  strftime(d, sizeof d, "%a %b ", &t);
  snprintf(d + strlen(d), sizeof d - strlen(d), "%d", t.tm_mday);
  centre(d, 160, 5, RGB565_WHITE);
  opens(o, sizeof o);
  if (strlen(o) > 24) o[24] = 0;
  centre(o, 235, 2, DIM);
  gfx->fillRoundRect(40, 150, 70, 60, 14, BTN); gfx->fillRoundRect(356, 150, 70, 60, 14, BTN);
  gfx->setTextColor(RGB565_WHITE); gfx->setTextSize(5);
  gfx->setCursor(62, 162); gfx->print("-"); gfx->setCursor(378, 162); gfx->print("+");
  gfx->fillRoundRect(158, 320, 150, 58, 16, GOLD);
  gfx->setTextColor(RGB565_BLACK); gfx->setTextSize(3); gfx->setCursor(197, 338); gfx->print("Done");
  centre("big +   small -   hold small: done", 400, 1, DIM);
  int p = pinChapter();
  if (p >= 0) {                                    // a pinned day: shown, and a pad to clear it
    char t[40];
    snprintf(t, sizeof t, "Pinned: %.24s", storyStr(storyChapter(p)["title"]));
    centre(t, 270, 2, GOLD);
    gfx->fillRoundRect(173, 412, 120, 36, 12, BTN);
    gfx->setTextColor(RGB565_WHITE); gfx->setTextSize(2); gfx->setCursor(197, 423); gfx->print("Unpin");
  }
}

void openDaySet(bool fromSettings) {
  fromSet = fromSettings;
  settings = false;
  daySetting = true;
  pick = time(nullptr);
  if (!clockOk()) {                                // unset: Dec 1 at noon
    struct tm t = {};
    t.tm_year = 2026 - 1900; t.tm_mon = 11; t.tm_mday = 1; t.tm_hour = 12; t.tm_isdst = -1;
    pick = mktime(&t);
  }
  Serial.printf("StoryPin: [dayset] open from=%s\n", fromSettings ? "settings" : "buttons");
  draw();
}

void daySetStep(int dir) {
  struct tm t;
  localtime_r(&pick, &t);
  t.tm_mday += dir; t.tm_isdst = -1;               // mktime rolls months and years over
  pick = mktime(&t);
  draw();
}

void daySetClose(bool save) {
  daySetting = false;
  lastTouch = millis();
  gfx->fillScreen(RGB565_BLACK);
  if (!save) { Serial.println("StoryPin: [dayset] cancel"); if (fromSet) openSettings(); else stageRedraw(); return; }
  clockSetLocal(pick);
  char d[12];
  storyDate(d, sizeof d);
  Serial.printf("StoryPin: [clock] manual set=%s\n", d);
  preview = false;
  openToday();
}

void daySetTap(int16_t x, int16_t y) {
  if (y >= 408 && x > 160 && x < 306 && pinChapter() >= 0) { pinClear(); draw(); return; }
  if (y >= 310 && y < 390 && x > 140 && x < 326) daySetClose(true);
  else if (y >= 130 && y < 230 && x < 130) daySetStep(-1);
  else if (y >= 130 && y < 230 && x > 336) daySetStep(1);
}
