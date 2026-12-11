#include "walk.h"
#include "stage.h"
#include "story.h"
#include "pin.h"

bool retell = false;
static bool toToday = false;                      // v1.27: the walk ends in today's chapter, played for real
bool retellOn() { return retell && preview; }

static int lastOpen() { int p = pinChapter(); return p >= 0 ? p : storyToday(); }
// WHY: a chapter opened by a find or an event may still be shut; the story so far skips it.
static int nextOpen(int from, int step) {
  for (int i = from, to = lastOpen(); i >= 0 && i <= to; i += step) if (storyChapterOpen(i) || storyFound(i)) return i;
  return -1;
}

int chapterBefore(int i) { return nextOpen(i - 1, -1); }
int chapterAfter(int i) { return nextOpen(i + 1, 1); }

void retellStart() {
  int first = nextOpen(0, 1);
  if (first < 0) { Serial.println("StoryPin: [retell] nothing open yet"); openToday(); return; }
  retell = true; preview = true; toToday = false;
  Serial.printf("StoryPin: [retell] the story so far: ch %d..%d\n", first + 1, lastOpen() + 1);
  openChapter(first);
}

// REF: CONTRACTS §2ac (v1.27) — after Start over > From the top: day 1's chapter on, each in turn, and today's for
// real at the end (found, saved). False when today's is the first: it just plays.
bool retellToToday() {
  int first = nextOpen(0, 1);
  if (first < 0 || first >= lastOpen()) return false;
  retell = true; preview = true; toToday = true;
  Serial.printf("StoryPin: [retell] from the top: ch %d, then today's ch %d for real\n", first + 1, lastOpen() + 1);
  openChapter(first);
  return true;
}

void retellEnd() {
  Serial.println("StoryPin: [retell] told: home");
  retell = false; preview = false; toToday = false;
  openToday();
}

bool retellBack() {
  if (!retellOn()) return false;
  int i = nextOpen(cur - 1, -1);
  if (i < 0) { retellEnd(); return true; }        // back from the very first page: home
  Serial.printf("StoryPin: [retell] back to ch=%d\n", i + 1);
  openChapter(i);
  return true;
}

void previewNext() {
  int n = storyChapters();
  if (!n) { stageRedraw(); return; }
  if (retellOn()) {                               // the next day's chapter, or home after today's
    int i = nextOpen(cur + 1, 1);
    if (i < 0) { retellEnd(); return; }
    if (toToday && i == lastOpen()) {             // today's chapter: the walk ends, this one counts
      retell = false; preview = false; toToday = false;
      Serial.printf("StoryPin: [retell] today's ch=%d, for real\n", i + 1);
      openChapter(i);
      return;
    }
    Serial.printf("StoryPin: [retell] next ch=%d\n", i + 1);
    openChapter(i);
    return;
  }
  bool was = preview;
  retell = false; preview = true;
  openChapter(!was || cur < 0 ? 0 : (cur + 1) % n);   // from chapter 1 (v1.21), then in list order, round again
  char t[64];
  snprintf(t, sizeof t, "Preview: %s", storyStr(storyChapter(cur)["title"]));
  say(t);
  nextAt = millis() + 1200;
}
