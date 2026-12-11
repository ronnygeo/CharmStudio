// A wake from sleep comes back to the same place (CONTRACTS §3d, v1.27). WHY (2026-12-01): a wake should
// restore the same screen: a chapter, the elf's home, the Games Room, the Riddle Shelf. The note lives in RTC memory,
// so only a deep sleep keeps it; a restart or power-on starts as usual. A game round is not resumed: its room is.
#include "resume.h"
#include <esp_sleep.h>
#include "clock.h"
#include "stage_in.h"
#include "story.h"

struct Snap { uint32_t magic, day; int8_t mode; int16_t cur, place, today; bool preview; };
static RTC_DATA_ATTR Snap snap;
static const uint32_t MAGIC = 0x52534D31;        // "RSM1"

static uint32_t dayNum() {
  time_t now = time(nullptr); struct tm t; localtime_r(&now, &t);
  return (uint32_t)(t.tm_year * 366 + t.tm_yday + 1);
}

void resumeNote(int today) {
  if (dark || settings || updating || !storyReady || mode == BANNER || mode == REACT) return;   // keep the last real screen
  snap = { MAGIC, clockOk() ? dayNum() : 0, (int8_t)mode, (int16_t)cur, (int16_t)place, (int16_t)today, preview };
}

void resumeForget() { snap.magic = 0; }

bool resumeTake(int today) {
  bool woke = esp_sleep_get_wakeup_cause() != ESP_SLEEP_WAKEUP_UNDEFINED;
  if (!woke || snap.magic != MAGIC) return false;
  snap.magic = 0;                                 // once
  // WHY: after Start over the grown-up looks, then it sleeps; the child's first open must be the chosen start, not that look.
  if (storyNum('s', "clean")) { if (!storyNum('s', "fresh")) storySetNum('s', "clean", 0); Serial.println("StoryPin: [resume] after Start over: clean"); return false; }
  if (!clockOk() || snap.day != dayNum() || snap.today != today) { Serial.println("StoryPin: [resume] another day: the usual open"); return false; }
  Mode m = (Mode)snap.mode;
  bool story = !snap.preview && snap.cur >= 0 && (m == HUNT || m == FOUND);
  Serial.printf("StoryPin: [resume] mode=%d ch=%d place=%d -> %s\n", (int)m, snap.cur, snap.place, story ? "the chapter" : "the room");
  if (story) { openChapter(snap.cur); return true; }   // its act comes back too (actRestore)
  cur = today; storyReady = true;
  enter(WAIT);                                    // home: the workshop, the elf, the sky
  if (snap.place > 0 && snap.place < placeCount()) enterPlace(snap.place, true);   // and the same room
  return true;
}
