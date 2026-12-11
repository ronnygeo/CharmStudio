// REF: CONTRACTS §2c, §2m, §2n — the stage's input: a tap on the picture or the words, the two side buttons, and
// the find counted toward its reveal. Split from stage.cpp (2026-12-01) to keep both under 300 lines.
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
#include "stage_in.h"

// A hunt tap before the last: tap 1 a ring and a wiggling glow at the find, later ones a sparkle burst (§2c).
// REF: CONTRACTS §2n — a find's "how": tap (default), rub or shake. Only that move counts.
// GOT: a story built by an app from before §2n has no "how". Then the scene's last page says what to do:
// "Rub ..." or "Shake ..." there means that move; anything else is taps.
static const char *findHow() {
  JsonObject f = findNow();
  if (f["how"].is<const char *>()) return f["how"];
  JsonObject a = actNow();
  JsonArray pg = a.isNull() ? ch()["pages"].as<JsonArray>() : a["pages"].as<JsonArray>();
  const char *last = pg.size() ? storyStr(pg[pg.size() - 1]) : "";
  if (strstr(last, "Shake") || strstr(last, "shake the")) return "shake";
  if (strstr(last, "Rub") || strstr(last, "rub the")) return "rub";
  return "tap";
}
static void huntCount(int16_t x, int16_t y);
static void huntTap(int16_t x, int16_t y) {
  // GOT (2026-11-30): an eager 4th tap cut a creature's 1.5 s found clip; it plays out first.
  if (revealed) { if (revealHold && millis() - revealAt < 1500) return; actNext(true); return; }
  // REF: CONTRACTS §2m (v1.21) — a tap on a page before the ask turns it now. WHY: children waited for the voice.
  if (page < huntPages() - 1) { page++; Serial.printf("StoryPin: [hunt] tap turns to page=%d\n", page); showPage(); return; }
  if (findMoreTap(x, y)) return;                  // §2n v1.24: trace, tilt, rhythm, blow and choice take their own taps
  if (strcmp(findHow(), "tap")) {                 // this one wants a rub, hold or shake: three taps do it too
    tapfxStart(TAPFX_RIPPLE, 0, x, y);
    if (LittleFS.exists("/snd/tap1.wav")) soundPlay("/snd/tap1.wav");   // WHY: silent taps read as broken
    if (++tried < 3 && taps == 0) return;           // three taps stand in for the first move, one each after
    Serial.printf("StoryPin: [hunt] taps stand in for how=%s\n", findHow());
    stageMove(findHow()); return;
  }
  huntCount(x, y);
}
// For the guide (chores.cpp): what the scene on show wants, and where. False when nothing is asked right now.
bool stageWants(int &x, int &y, const char *&how) {
  if (mode != HUNT || revealed || !storyReady || page < huntPages() - 1) return false;
  JsonObject f = findNow();
  x = (int)(f["x"] | 120) * 466 / 240; y = (int)(f["y"] | 120) * 466 / 240; how = findHow();
  return true;
}
void stageMove(const char *how) {
  // WHY: a fidget or shake on page 0 solved the find before the story was read.
  if (mode != HUNT || revealed || !storyReady || page < huntPages() - 1 || strcmp(findHow(), how)) return;
  JsonObject f = findNow();
  Serial.printf("StoryPin: [hunt] move=%s n=%d\n", how, taps + 1);
  huntCount((int)(f["x"] | 120) * 466 / 240, (int)(f["y"] | 120) * 466 / 240);
}
static void huntCount(int16_t x, int16_t y) {
  JsonObject f = findNow();
  int need = f["taps"] | 3;
  tried = 0;
  int16_t fx = (int)(f["x"] | 120) * 466 / 240, fy = (int)(f["y"] | 120) * 466 / 240;
  if (++taps >= need) { if (actNow().isNull()) enter(FOUND); else actReveal(fx, fy); return; }
  if (f["closer"] | false) findCloser(fx, fy, taps, need);   // §2n closer: each tap walks in toward the spot
  tapfxStart(taps == 1 ? TAPFX_RING : TAPFX_BURST, taps, x, y, fx, fy);
  const char *s = taps == 1 ? "/snd/tap1.wav" : "/snd/tap2.wav";
  if (LittleFS.exists(s)) soundPlay(s);
}

void stageTap(int16_t x, int16_t y) {
  if (gameOn()) { gameTap(x, y); return; }        // §2aa: a game has its own taps
  if (zoomActive() && y < 284) return;            // §2o: while zoomed, the picture's taps belong to the zoom
  if (doorShowing) { doorTap(); return; }
  bool magic = storyReady && y < BAND_Y && (mode == HUNT || mode == WAIT || mode == DONE) && !(mode == HUNT && revealed);
  // A wisp or a secret spot: never a find tap (§2d). GOT: in a job's place a wisp under the finger ate the tap, so
  // a child's taps "did not register": there, and in a story, the wisp pops and the tap still counts.
  if (magic && magicTap(x, y, stageSpots()) && mode != HUNT && !(mode == WAIT && choreReady(place))) return;
  if (y < BAND_Y && mode != HUNT && mode != REACT) tapfxStart(TAPFX_RIPPLE, 0, x, y);   // a sparkle wherever it lands
  if (mode == BANNER) { endBanner(); return; }
  if (!storyReady || mode == REACT) return;
  if (mode == WAIT) { homeTap(x, y); return; }
  // REF: CONTRACTS §2m "Tap the words to hear them" (v1.16): the words are read again; pages turn by themselves.
  // REF: CONTRACTS §2n (v1.21) — in a story a tap anywhere counts, the words too. WHY: half the taps fell there.
  if (mode == HUNT) { huntTap(x, y); return; }
  if (mode == DONE && preview) { previewNext(); return; }   // §3c v1.21: a walk-through: a tap at a chapter's end opens the next
  if (mode == DONE && !preview && chapterAfter(cur) >= 0) { openChapter(chapterAfter(cur)); return; }   // §2ac: an earlier day read: on to the next
  if (mode == DONE && choreAny() && !preview) { Serial.println("StoryPin: [stage] the day is done: on to the home world"); enter(WAIT); return; }   // §2r: anywhere
  if (y >= BAND_Y) { showPage(true); return; }
  if (mode == DONE) { replay = true; enter(FOUND); }
}

// One step out: a place → where it was entered from; a page → the one before; a finished find → its
// first page again; the home scene → the banner.
void stageBack() {
  if (gameOn()) { gameStop(); return; }
  if (doorShowing) { doorTap(); return; }
  if (mode == BANNER) { endBanner(); return; }
  if (mode == REACT) { if (pending < 0) endReact(); return; }
  if (mode == WAIT && place > 0) { enterPlace(max((int)placeAt(place).parent, 0), true); return; }
  if (mode == WAIT) { if (storyStr(storyBanner()["words"])[0]) banner(); return; }   // no banner: home is the top
  if (mode == HUNT && !revealed && actBack()) return;   // page 0 of an act: the previous act's last page
  if ((mode == HUNT || mode == DONE) && page > 0) { page--; showPage(); return; }
  if (mode == HUNT && !revealed && retellBack()) return;   // §2ac: the story so far, a chapter back
  // REF: CONTRACTS §2ac (v1.26) — page one of a story: back a day, played for real. WHY (2026-12-01): after a start-
  // over on a later day the letter chapter was never seen; back from page one went home and skipped it.
  if (mode == HUNT && !revealed && !preview && act == 0) { int p = chapterBefore(cur); if (p >= 0) { Serial.printf("StoryPin: [stage] back a day: ch=%d\n", p + 1); openChapter(p); return; } }
  if (mode == HUNT && !revealed && choreAny() && !preview) { enter(WAIT); return; }   // the first page: out to home
  if (mode == DONE) { replay = true; enter(DONE); }
}

void stageAction() {
  // REF: CONTRACTS §2ac — in the story so far the big button goes on, past a find too. WHY: children step with buttons.
  if (retellOn() && mode == HUNT && !revealed && page == huntPages() - 1 && !gameOn() && !doorShowing) {
    JsonObject f = findNow();
    taps = max(0, (int)(f["taps"] | 3) - 1);
    huntCount((int)(f["x"] | 120) * 466 / 240, (int)(f["y"] | 120) * 466 / 240);
    return;
  }
  if (mode == BANNER) endBanner();
  else if (mode == WAIT && place == 0) homeAction();
  else stageTap(233, 140);                        // a tap on the middle of the picture
}

