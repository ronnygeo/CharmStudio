#include "chores.h"
#include "dream.h"
#include "zoom.h"
#include "stage.h"
#include "clock.h"
#include "findfx.h"
#include <LittleFS.h>
#include "board.h"
#include "caption.h"
#include "charge.h"
#include "sound.h"
#include "story.h"
#include "tapfx.h"
#include "dayset.h"
#include "acts.h"
#include "magic.h"
#include "cues.h"
#include "boottrace.h"
#include "wall.h"
#include "door.h"
#include "games.h"
#include "pin.h"
#include "unpack.h"
#include "findmore.h"
#include "walk.h"
#include "resume.h"
#include "guest.h"
#include "stage_in.h"

Mode mode = HUNT, back = WAIT;
Spv clip;
uint32_t frame = 0, nextAt = 0, lastTouch = 0;
int page = 0, place = 0, pending = -1, cur = -1, sleeps = 0;
bool preview = false, dark = false, settings = false, updating = false, reactResume = false, storyReady = false, tired = false;
int volume = 100, bright = 170;
String capText;                                  // the words of the place or surprise on show
int taps = 0; static int todayIdx = -2;
static char todayDate[12] = "";
bool replay = false;                      // a second look at the find: no words read again
static bool fresh = true;                        // the banner after power-on picks the day's chapter

void say(const char *t, int p, int n) { cueSay(t, p, n); }

static bool shownFirst = true;                   // the clip's first frame is on screen
static void (*afterFirst)() = nullptr;
void stageAfterFirstFrame(void (*f)()) { afterFirst = f; }

bool playClip(const char *path) {
  dreamStart(path);                               // §2q: a new scene arrives through the dream spiral
  clipNote(path); frame = 0; nextAt = 0;
  shownFirst = false;
  return path && path[0] && spvOpen(clip, path);
}

JsonObject ch() { return storyChapter(cur); }
// In an act: its own pages from 0. In the chapter's scene: the letter, then the pages.
int huntPages() {
  JsonObject a = actNow();
  return a.isNull() ? 1 + ch()["pages"].as<JsonArray>().size() : max(1, (int)a["pages"].as<JsonArray>().size());
}
static const char *huntLine(int k) {
  JsonObject a = actNow();
  if (!a.isNull()) return storyStr(a["pages"][k]);
  return k == 0 ? storyStr(ch()["letter"]) : storyStr(ch()["pages"][k - 1]);
}
JsonObject findNow() { JsonObject a = actNow(); return a.isNull() ? ch()["find"] : a["find"]; }
JsonObject stageFind() { return findNow(); }
static bool holdFound = false;                   // no done.spv: found.spv's last frame held (§2e)

static void chapterFile(char *p, size_t n, const char *file) { snprintf(p, n, "%s/%s", storyStr(ch()["dir"]), file); }

static void playChapter(const char *name) {
  char p[48], file[16];
  snprintf(file, sizeof file, "%s.spv", name);
  chapterFile(p, sizeof p, file);
  if (!playClip(p)) say("This page is missing. Ask a grown-up!");
}

// The hunt's picture: the act's own clip, else the chapter's scene. Done: done.spv, else found.spv held.
static void playScene() { JsonObject a = actNow(); if (a.isNull() || !playClip(storyStr(a["clip"]))) playChapter("scene"); }
static void playDone() {
  char p[48];
  chapterFile(p, sizeof p, "done.spv");
  holdFound = !LittleFS.exists(p);
  if (!holdFound) { playChapter("done"); return; }
  playChapter("found");
  if (clip.n) frame = clip.n - 1;
  int16_t fx = (int)(ch()["find"]["x"] | 120) * 466 / 240, fy = (int)(ch()["find"]["y"] | 120) * 466 / 240;
  tapfxHold(fx, fy);
}

void playFallback() {                             // the first chapter's scene behind the home words
  if (!storyChapters()) return;
  int keep = cur;
  cur = 0;
  playChapter("scene");
  cur = keep;
}

static void soundIf(const char *p, bool queue) {
  if (!p || !p[0] || !LittleFS.exists(p)) return;   // no narration on the board: the words alone
  if (queue) soundQueue(p); else soundPlay(p);
  cueVoice(p);                                    // a paused line: its words as they are said (§2g)
}

// The page's narration: v<k>.spa in the chapter's folder (letter, pages, found, after), or the home world's.
void narrate(bool after) {
  if (mode == BANNER) { soundIf(storyStr(storyBanner()["voice"]), false); return; }
  if (mode == REACT) return;                      // a surprise speaks when it starts
  if (mode == WAIT) {
    if (place > 0) { soundIf(placeAt(place).voice, false); return; }
    if (page == 1 || !sleeps) { soundIf(placeAt(0).voice, false); return; }
    soundIf(storyCountdownVoice(sleeps).c_str(), false);
    return;
  }
  if (mode != HUNT && mode != DONE) return;
  char p[48], file[12];
  JsonObject a = actNow();
  if (mode == HUNT && !a.isNull()) { actVoice(p, sizeof p, page); soundIf(p, after); return; }
  snprintf(file, sizeof file, "v%d.spa", mode == HUNT ? page : huntPages() + page);
  chapterFile(p, sizeof p, file);
  soundIf(p, after);
}

void showPage(bool speak) {
  if (mode == BANNER) say(tired ? TIRED_WORDS : storyStr(storyBanner()["words"]));
  else if (mode == REACT || (mode == WAIT && place > 0)) say(capText.c_str());
  else if (mode == WAIT) {
    if (sleeps) say(page ? placeAt(0).words : storyCountdownWords(sleeps).c_str(), page, placeCount() ? 2 : 1);
    else say(placeAt(0).words);
  } else if (mode == HUNT) say(huntLine(page), page, huntPages());
  else if (mode == FOUND) say(storyStr(ch()["found"]));
  else say(storyStr(ch()[page ? "after" : "found"]), page, 2);
  if (speak) narrate();
}

int tried = 0;                             // taps on a find that wants another move
void enter(Mode m) {
  mode = m;
  page = 0;
  findReset();
  holdFound = false;
  tapfxHold(-1, -1);
  if (m == WAIT) place = 0;
  Serial.printf("StoryPin: [enter] ch=%s mode=%s preview=%d\n", cur >= 0 ? storyStr(ch()["id"]) : "-", stageModeName(), preview);
  if (m == WAIT) { place = 0; wallPlay(); homePrefetch(); }
  if (m == HUNT) { taps = 0; tried = 0; revealed = false; playScene(); }
  if (m == FOUND) {
    playChapter("found");
    if (preview || !storyHeard(cur)) {            // the chapter's sound plays the first time it is found
      soundIf(storyStr(ch()["sound"]), false);
      if (!preview) storySetHeard(cur);
    }
    if (!preview) storySetFound(cur);
  }
  if (m == DONE) playDone();
  showPage(false);
  if (m == DONE) { if (!replay) narrate(true); }   // behind the music box, not over it
  else if (m != FOUND) narrate();
  if (m == DONE) replay = false;
}

void openChapter(int i) {
  cur = i;
  storyReady = true;
  fresh = false;
  Serial.printf("StoryPin: [openChapter] ch=%s title=\"%s\" preview=%d\n", storyStr(ch()["id"]), storyStr(ch()["title"]), preview);
  doorCancel();
  actRestore();
  if (doorWanted(i) && doorShow(i)) { mode = HUNT; return; }   // today's door first (§2j)
  enter(HUNT);
}

void openChapterAt(int a) { act = a; enter(HUNT); }
void openToday() {
  bool woke = fresh;                               // the first open since it started
  fresh = false;
  todayIdx = pinChapter() >= 0 ? pinChapter() : storyToday();   // a pinned day wins over the calendar
  guestPick();                                     // v1.27 §2ad: who walks the home world today
  storyDate(todayDate, sizeof todayDate);
  sleeps = todayIdx < 0 ? storySleeps() : 0;
  Serial.printf("StoryPin: [openToday] date=%s ch=%s sleeps=%d\n", todayDate[0] ? todayDate : "unset",
                todayIdx >= 0 ? storyStr(storyChapter(todayIdx)["id"]) : "home", sleeps);
  if (!storyOk()) { say("The story is not on me yet. Ask a grown-up!"); storyReady = false; return; }
  if (todayIdx < 0) { cur = -1; storyReady = true; enter(WAIT); return; }
  if (todayDate[0] && !preview) storyRemember(todayIdx);
  if (woke && !preview && resumeTake(todayIdx)) return;   // v1.27: back to the same place, same day
  // REF: CONTRACTS §2r — today's story already done, in a story with jobs: straight to the home world (the zoo).
  if (!preview && storyFound(todayIdx) && choreAny()) { cur = todayIdx; storyReady = true; Serial.println("StoryPin: [openToday] today is done: the home world"); enter(WAIT); return; }
  // Once a day (2026-11-26): the first open plays today's story; any open after it starts at home, where the big
  // star (home hints) brings the story back. WHY: a child wants the elf and the games, not page one again.
  time_t now = time(nullptr); struct tm t; localtime_r(&now, &t);
  uint32_t day = (uint32_t)(t.tm_year * 366 + t.tm_yday + 1);
  bool trial = storyNum('s', "fresh"), top = !preview && storyNum('s', "top");   // v1.27: Start over > From the top
  if (!preview && clockOk() && choreAny()) {
    if (storyNum('s', "seen") == day) { cur = todayIdx; storyReady = true; Serial.println("StoryPin: [openToday] story seen today: the home world"); enter(WAIT); return; }
    // WHY (2026-12-01): the restart after Start over is the grown-up checking it; the child's first open still plays the story.
    if (storyNum('s', "fresh")) storySetNum('s', "fresh", 0); else storySetNum('s', "seen", day);
  }
  if (top && !trial) storySetNum('s', "top", 0);  // the first open uses it up; the grown-up's check after the restart does not
  if (top && retellToToday()) return;
  openChapter(todayIdx);
}

bool stageDayChanged() {
  char d[12];
  storyDate(d, sizeof d);
  return strcmp(d, todayDate) != 0;
}

void resume(Mode m) {
  mode = m == FOUND ? DONE : m;
  if (mode == WAIT) wallPlay();
  else if (cur >= 0 && mode == HUNT) playScene();
  else if (cur >= 0) playDone();
  showPage(false);
}

// Back to where the story was, or to the day's chapter after power-on or when the day moved on while it slept.
void endBanner() {
  if (fresh || (!preview && (stageDayChanged() || storyToday() != todayIdx))) { openToday(); return; }
  if (back != WAIT) { resume(back); return; }
  if (place > 0) { Serial.printf("StoryPin: [resume] dark wake: back in place=%s\n", placeAt(place).id); enterPlace(place, true); return; }   // v1.27
  openToday();                                    // home: its wall and its voice
}

void banner() {
  if (mode != BANNER && mode != REACT) back = mode;
  mode = BANNER;
  page = 0;
  if (!storyStr(storyBanner()["words"])[0] || !playClip(storyStr(storyBanner()["clip"]))) { endBanner(); return; }
  Serial.println("StoryPin: [banner] on");
  showPage();
}

void endReact() {
  if (finaleStep()) return;                       // the finale's next surprise (§2e)
  if (pending < 0 && choreAfter()) return;        // §2l: every job done today
  if (pending >= 0) enterPlace(pending);
  else if (reactResume) { reactResume = false; resume(back); }
  else enterPlace(place, true);
}

void stageRedraw() {
  nextAt = 0;
  if (storyReady) showPage(false);
}

int stageChapter() { return cur >= 0 && mode != WAIT ? cur : todayIdx >= 0 ? todayIdx : -1; }

// A story page turns itself once its voice has finished and a moment has passed, like a read-along book, up to
// the page that asks for an action. WHY: tapping the words to turn the page was a control nobody could see.
static void pager() {
  static int was = -1; static uint32_t shownAt = 0, quietAt = 0;
  int now = (int)mode * 100000 + cur * 1000 + act * 100 + page + (revealed ? 50 : 0);   // GOT: two acts on one page read as no change
  if (now != was) { was = now; shownAt = quietAt = millis(); }
  if (soundBusy() || dark || settings) { quietAt = millis(); return; }
  if (millis() - quietAt < 1800 || millis() - shownAt < 3000) return;
  if (mode == HUNT && revealed) { was = -1; actNext(); return; }
  if (mode == HUNT && page < huntPages() - 1) { page++; showPage(); return; }
  if (mode == DONE && page == 0) { page = 1; showPage(); return; }
  if (mode == DONE && retellOn()) { was = -1; previewNext(); return; }   // §2ac: on to the next day's chapter
  if (mode == DONE && !preview && chapterAfter(cur) >= 0) { was = -1; Serial.println("StoryPin: [stage] an earlier day read: the next"); openChapter(chapterAfter(cur)); return; }
  // REF: CONTRACTS §2r (v1.21) — the last page read, home by itself. WHY: children did not know to tap.
  if (mode == DONE && choreAny() && !preview) { was = -1; Serial.println("StoryPin: [stage] story read: home by itself"); enter(WAIT); }
}

void stageFrame() {
  resumeNote(todayIdx);                           // v1.27: a wake comes back here (resume.cpp)
  if (storyReady && !gameOn() && (mode == HUNT || mode == DONE)) pager();
  if (gameOn()) { if (dark || settings || mode != WAIT) gameStop(); else { gameFrame(); return; } }   // §2aa
  if (dark || settings || !clip.n || millis() < nextAt) { delay(5); return; }
  homeWalkDue();                                  // §2k: a phased walk starts on its loop frame
  nextAt = millis() + 1000 / (clip.n == 1 ? 10 : clip.fps);   // a still: only the overlays move, at 10 fps
  if (!spvShow(clip, frame)) { Serial.printf("StoryPin: [stageFrame] frame=%u ok=no\n", (unsigned)frame); spvClose(clip); return; }
  bootMark("frame1");
  if (!shownFirst) {
    shownFirst = true;
    stageHandover(afterFirst != nullptr);            // a page about to be drawn needs no redraw first
    seamLog();
    if (afterFirst) { void (*f)() = afterFirst; afterFirst = nullptr; f(); }   // the page waits for the picture
  }
  touchGo = true;
  chargeOverlay();                                // the battery mark, over the picture band only
  // REF: CONTRACTS §2s — a still surprise has one frame: hold it 3.2 s, and until its line has been read.
  if (mode == REACT && clip.n == 1 && pending < 0 && (millis() - clipAt < 3200 || soundBusy())) { frame = 0; return; }
  int nf = choreFrame(frame, clip.n);            // §2v: a job in steps plays its video one stretch per move
  if (nf >= 0) { frame = nf; return; }
  if (++frame >= (mode == WAIT ? clip.loop() : clip.n)) {   // §2u: a place's video loop may go there and back
    if (doorShowing) { doorClipEnd(); return; }
    if (mode == FOUND) { if (replay || !finaleStart()) enter(DONE); }
    else if (mode == BANNER) frame = clip.n / 2;   // hold on the banner (its sparkles keep turning) until a tap or press
    else if (mode == REACT) { if (pending >= 0) seamStart("walk-to-place"); endReact(); }
    else if (holdFound || (revealed && revealHold)) frame = clip.n - 1;       // held, kept alive by the glow and the magic layer
    else frame = 0;
  }
}
