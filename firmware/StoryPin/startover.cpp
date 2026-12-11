// REF: CONTRACTS §2ac (v1.27) — Start over asks how the next open begins. WHY (2026-12-01): grown-ups want the
// whole story from day 1 played up to today's as a choice, beside today's story alone. Choosing is the confirm:
// three big pills (Today's story, From the top, Cancel) replace the old tap-twice pill.
#include "startover.h"
#include "board.h"
#include "sound.h"
#include "story.h"

static const uint16_t GOLD = RGB565(240, 200, 110), DIM = RGB565(168, 159, 201), BTN = RGB565(46, 39, 80);
static bool open_ = false;

static void line(const char *t, int y, int size, uint16_t c) {
  gfx->setTextColor(c); gfx->setTextSize(size); gfx->setCursor(233 - (int)strlen(t) * 3 * size, y); gfx->print(t);
}
static void pill(int y, int h, const char *t, bool primary) {
  gfx->fillRoundRect(83, y, 300, h, h / 2, primary ? GOLD : BTN);
  line(t, y + h / 2 - 11, 3, primary ? RGB565_BLACK : RGB565_WHITE);
}

bool overOpen() { return open_; }
void overClose() { open_ = false; }

void overShow() {
  open_ = true;
  Serial.println("StoryPin: [startOver] choose");
  gfx->fillScreen(RGB565_BLACK);
  line("Start over", 52, 3, GOLD);
  line("Finds, pets and jobs go", 96, 2, DIM);
  pill(136, 66, "Today's story", true);
  line("plays today's story next", 210, 2, DIM);
  pill(246, 66, "From the top", false);
  line("day 1, then on to today's", 320, 2, DIM);
  pill(356, 52, "Cancel", false);
}

bool overTap(int16_t x, int16_t y) {
  bool today = y >= 126 && y < 232, top = y >= 236 && y < 342;
  if (!today && !top) {
    if (y < 346) return true;                     // between the pills: nothing
    open_ = false;
    Serial.println("StoryPin: [startOver] cancelled");
    return false;
  }
  Serial.printf("StoryPin: [startOver] chose=%s\n", top ? "from the top" : "today");
  soundStop();
  gfx->fillScreen(RGB565_BLACK);
  line("Starting over", 190, 4, GOLD);
  line(top ? "Day 1 is next" : "Today's story is next", 250, 2, DIM);
  delay(1200);
  storyFromTheTop(top);
  return true;
}
