// REF: CONTRACTS §2l — farm jobs. See chores.h.
#include "src/hal/charm_hal.h"
#include "findmore.h"
#include <LittleFS.h>
#include "chores.h"
#include "clock.h"
#include "cook.h"
#include "games.h"
#include "homehint.h"
#include "pets.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"
#include "stepfx.h"

static int count = 0, countPlace = -1;          // moves so far on the job on show
static int doneAt = -1;                         // §2v: the stepped job just done here rests until the next visit, clock or not
static bool allDue = false;                     // the all-done surprise waits for this one to end
static uint32_t endAt = 0;                      // §2v: the last step's show plays out, then the surprise (choreFrame)

static JsonObject jobOf(int i) { return storyPlaceObj(i)["chore"]; }
// REF: CONTRACTS §2v — a job in steps: one move each, in order. With "cuts" (a video place) each move plays
// the video on to its next stop; without (a photo) the steps and their lines work the same over the still.
static int stepsOf(int i) { return jobOf(i)["steps"].size(); }
static bool stepVideo(int i) { int S = stepsOf(i); return S && i == place && clip.n > 1 && (int)jobOf(i)["cuts"].size() == S + 1; }
static const char *howNow(int i) {
  JsonObject j = jobOf(i);
  int S = stepsOf(i), k = countPlace == i ? count : 0;
  const char *how = S ? (j["steps"][min(k, S - 1)] | "tap") : (j["how"] | "tap");
  return !halCaps().motion && !strcmp(how, "shake") ? "rub" : how;   // REF: docs/CHARM-STANDARD.md fallbacks
}
bool choreAt(int i) { return i > 0 && !jobOf(i).isNull(); }
// REF: CONTRACTS §2aa — a game: a job whose move is to play it. Older firmware (no such game): a plain tap job.
bool choreGame(int i) { return choreAt(i) && gameKnown(jobOf(i)["game"] | ""); }
// A story with jobs has a world to come back to all day (a zoo, a farm).
bool choreAny() { for (int i = 1; i < placeCount(); i++) if (choreAt(i)) return true; return false; }

// WHY: no clock yet — a job is ready, so a fresh charm is never a dead farm.
bool choreReady(int i) {
  if (!choreAt(i)) return false;
  if (choreGame(i)) return true;                 // a game never rests: play again at once
  uint32_t last = storyNum('j', placeAt(i).id), now = (uint32_t)time(nullptr);
  uint32_t every = (uint32_t)(jobOf(i)["every"] | 180) * 60;
  return !clockOk() || last == 0 || now < last || now - last >= every;
}
// The line for this visit and its voice: ready lines while the job waits, rest lines while it rests, taken in
// turn so no two visits in a row sound the same. nullptr: the place's own words (a story with no lists).
static int pick = 0;
static uint32_t visits = 0;
static JsonArray linesFor(int i, bool voices) {
  JsonObject j = jobOf(i);
  if (!choreReady(i)) return j[voices ? "rest_voices" : "rest"];
  if (petMood(i) == 0 && j["sad"].size()) return j[voices ? "sad_voices" : "sad"];   // §2w: it missed them
  return j[voices ? "ready_voices" : "ready"];
}
// §2aa: a game on a day it shows a new look says what is new ("looks", one line for each of looks 1-3).
static int lookLine(int i) { if (!choreGame(i) || !choreReady(i)) return 0; int k = gameLookFor(i); return k > 0 && (int)jobOf(i)["looks"].size() >= k ? k : 0; }
const char *choreWords(int i) {
  if (!choreAt(i)) return nullptr;
  if (int k = lookLine(i)) return storyStr(jobOf(i)["looks"][k - 1]);
  if (const char *c = cookLine(i, false)) return c;   // §2ab: today's recipe, or what was made
  JsonArray a = linesFor(i, false);
  if (!a.size()) return nullptr;
  pick = (storyNum('n', placeAt(i).id) + visits++) % a.size();   // times done + visits this power-on
  return storyStr(a[pick]);
}
const char *choreVoice(int i) {
  if (!choreAt(i)) return nullptr;
  if (int k = lookLine(i)) return storyStr(jobOf(i)["looks_voices"][k - 1]);
  if (cookJob(i)) return cookLine(i, true);          // §2ab: never the place's own line
  JsonArray a = linesFor(i, true);
  return a.size() ? storyStr(a[pick % a.size()]) : nullptr;
}

static uint32_t dayOf(uint32_t t) { return t / 86400; }
// Every job done at least once today (UTC day: close enough for a farm).
static bool allToday() {
  int jobs = 0;
  uint32_t today = dayOf((uint32_t)time(nullptr));
  for (int i = 1; i < placeCount(); i++) {
    if (!choreAt(i) || !petLive(i) || choreGame(i)) continue;   // §2w: a pet counts at the stage it is at; a game is never a duty
    jobs++;
    if (dayOf(storyNum('j', placeAt(i).id)) != today) return false;
  }
  return jobs > 0;
}

static void finish() {
  Place &p = placeAt(place);
  uint32_t n = storyNum('n', p.id);
  storySetNum('j', p.id, (uint32_t)time(nullptr));
  storySetNum('n', p.id, n + 1);
  petCared(place);
  count = 0;
  if (stepVideo(place)) doneAt = place;
  Serial.printf("StoryPin: [chore] done=%s times=%lu\n", p.id, (unsigned long)(n + 1));
  uint32_t today = dayOf((uint32_t)time(nullptr));
  if (clockOk() && allToday() && storyNum('a', "farm") != today) { storySetNum('a', "farm", today); allDue = true; }
  // REF: CONTRACTS §2v (v1.21) — the job's surprises: a random one, never the same twice running. None: just rest.
  for (int i = 0; i < p.nz; i++) {
    Zone &z = p.z[i];
    if (!z.fx.size()) continue;
    int m = z.fx.size(), last = (int)storyNum('r', p.id) - 1, k = m > 1 ? (int)(esp_random() % (m - (last >= 0 ? 1 : 0))) : 0;
    if (m > 1 && last >= 0 && k >= last) k++;
    storySetNum('r', p.id, k + 1);
    const char *id = z.fx[k % m];
    if (id && (stepVideo(place) ? fxSay(id) : startFx(id, false))) return;   // §2v: the video plays on under the line
  }
  if (!stepVideo(place)) enterPlace(place, false);
}

void choreGameDone(int i) { if (mode == WAIT && place == i && choreGame(i)) finish(); }   // games.cpp: the round is over

// Where a step's show happens: the top of the living part of the picture (its mouth), else the middle. 240 units, as alive.cpp.
static void fxSpot(int16_t &x, int16_t &y) {
  JsonObject al = storyPlaceObj(place)["alive"];
  x = al.isNull() ? 233 : (int)(al["x"] | 120) * 466 / 240;
  y = al.isNull() ? 150 : ((int)(al["y"] | 86) - (int)(al["ry"] | 36) / 3) * 466 / 240;
}
static void purr() {                              // at most one at a time: a rub keeps it going, never restarts it
  if (soundBusy() || !LittleFS.exists("/snd/fx-purr.wav")) return;
  Serial.println("StoryPin: [chore] purr");
  soundPlay("/snd/fx-purr.wav");
}
static void move(const char *how, int16_t x, int16_t y) {
  if (mode != WAIT || !choreAt(place)) return;
  JsonObject j = jobOf(place);
  if (choreGame(place)) { if (!strcmp(how, "tap") && !gameOn()) gameStart(place, j["game"] | ""); return; }
  // REF: CONTRACTS §2v (v1.21) — a pet that breathes purrs when rubbed, whatever the job wants. WHY: a child rubbed and
  // nothing answered.
  bool pet = !storyPlaceObj(place)["alive"].isNull();
  if (pet && !strcmp(how, "rub")) purr();
  if (countPlace != place) { countPlace = place; count = 0; }
  int S = stepsOf(place);
  if (doneAt == place || (S && count >= S)) return;   // §2v: just done, or the last step's video is still playing out
  if (strcmp(howNow(place), how) != 0) return;      // not this job's move (a tap has had its ripple from stageTap)
  if (!choreReady(place)) {                      // resting: no count, but a touch still answers (v1.21)
    Serial.printf("StoryPin: [chore] resting=%s\n", placeAt(place).id);
    tapfxStart(TAPFX_BURST, 1, x, y); if (pet) purr();
    return;
  }
  int need = S ? S : strcmp(how, "shake") ? (j["need"] | 3) : 1;   // GOT: a second shake is rarely caught: one shake does the job
  count++;
  Serial.printf("StoryPin: [chore] job=%s how=%s n=%d/%d\n", placeAt(place).id, how, count, need);
  const char *fx = S ? (j["step_fx"][count - 1] | "") : "";       // §2v: the step's own show and noise
  if (*fx) { int16_t sx, sy; fxSpot(sx, sy); stepfxStart(fx, sx, sy); }
  if (count >= need) {                          // a video: choreFrame finishes when it has played out
    if (stepVideo(place)) return;
    if (!*fx) { finish(); return; }
    // WHY: the surprise's own opening hid the ball in flight, so its noise and its show come first.
    char last[32]; snprintf(last, sizeof last, "/snd/fx-%s.wav", fx);
    if (LittleFS.exists(last)) soundPlay(last);
    endAt = (millis() + 1700) | 1;
    return;
  }
  if (!*fx) tapfxStart(count == 1 ? TAPFX_RING : TAPFX_BURST, count, x, y, 233, 142);
  char snd[32]; const char *s = count == 1 ? "/snd/tap1.wav" : "/snd/tap2.wav";
  if (*fx) { snprintf(snd, sizeof snd, "/snd/fx-%s.wav", fx); if (LittleFS.exists(snd)) s = snd; }
  if (S) { placeSay(storyStr(j["step_words"][count - 1]), s, storyStr(j["step_voices"][count - 1])); return; }   // what to do next
  if (!soundBusy() && LittleFS.exists(s)) soundPlay(s);
}

bool choreTap(int16_t x, int16_t y) {
  if (!choreAt(place)) return false;
  move("tap", x, y);
  return true;                                    // a job's place: a picture tap never plays its surprise directly
}
void choreMove(const char *how) { move(how, 233, 142); }

int choreHearts() {
  if (!choreAt(place)) return 0;
  if (doneAt == place || !choreReady(place)) return 3;
  int S = stepsOf(place), need = S ? S : (int)(jobOf(place)["need"] | 3), k = countPlace == place ? count : 0;
  return constrain(k * 3 / max(need, 1), 0, 3);
}
// The way back: a round button with an arrow, bottom left of every place. WHY: "tap the words to go back" was
// a rule nobody could see. Tapping the words still works.
// v1.16: bigger (48 px across, 76 px to tap, 7 mm; a 5 mm button failed 7-year-olds in NN/g's tests).
// v1.16 also: top centre, where the dome is clear of the tiles and away from a thumb holding the edge.
static const int BACK_X = 233, BACK_Y = 40, BACK_R = 24, BACK_HIT = 40;   // GOT: BR is a register name in the chip's headers
bool choreBack(int16_t x, int16_t y) { return mode == WAIT && place > 0 && (x - BACK_X) * (x - BACK_X) + (y - BACK_Y) * (y - BACK_Y) <= BACK_HIT * BACK_HIT; }
// A pressed tile: a bright ring round it for 400 ms. WHY: under-7s miss quiet feedback; every touch should answer.
static int16_t flX0, flY0, flX1, flY1; static uint32_t flAt = 0;
void choreFlash(int x0, int y0, int x1, int y1) { flX0 = x0; flY0 = y0; flX1 = x1; flY1 = y1; flAt = millis() | 1; if (LittleFS.exists("/snd/tap1.wav") && !soundBusy()) soundPlay("/snd/tap1.wav"); }
static void flashDraw() {
  uint32_t t = millis() - flAt;
  if (!flAt || t > 400) { flAt = 0; return; }
  int a = 255 - (int)(t * 200 / 400), grow = (int)(t / 60);
  for (int k = 0; k < 4; k++) {
    int x0 = flX0 - 2 - grow - k, y0 = flY0 - 2 - grow - k, x1 = flX1 + 1 + grow + k, y1 = flY1 + 1 + grow + k;
    for (int x = x0; x <= x1; x++) { fxBlend(x, y0, 0xFFF4, a); fxBlend(x, y1, 0xFFF4, a); }
    for (int y = y0; y <= y1; y++) { fxBlend(x0, y, 0xFFF4, a); fxBlend(x1, y, 0xFFF4, a); }
  }
  for (int y = flY0; y < flY1; y += 2) for (int x = flX0 + (y & 2); x < flX1; x += 4) fxBlend(x, y, 0xFFFF, a / 5);   // and a little lighter
}
static void backDraw() {
  fxDisc(BACK_X, BACK_Y, BACK_R + 8, 0x0000, 180);
  for (int k = 0; k < 3; k++) fxRing(BACK_X, BACK_Y, BACK_R - k, 0xFFFF, 240);
  for (int d = 0; d <= 11; d++) for (int y = -d; y <= d; y++) fxBlend(BACK_X - 13 + d, BACK_Y + y, 0xFFFF, 255);   // the arrow's head
  for (int y = -3; y <= 3; y++) for (int x = -2; x <= 13; x++) fxBlend(BACK_X + x, BACK_Y + y, 0xFFFF, 255);         // and its tail
}
bool choreWhole() { return !stepVideo(place) || (count == 0 && doneAt != place && choreReady(place)); }
// §2v: where a stepped job's video starts when its place opens: the whole egg when ready, the end when resting.
int choreStart(int i) {
  doneAt = -1; endAt = 0;
  if (!stepsOf(i)) return 0;
  countPlace = i; count = 0;                      // WHY: the ready line asks for step one, so every visit starts there
  return stepVideo(i) && !choreReady(i) ? (int)(jobOf(i)["cuts"][stepsOf(i)] | 0) : 0;
}
// The frame after f in a stepped job's video; -1: not one (the plain loop). Waiting: the first stretch there and
// back. A step: forwards to its cut, then held. The last: to the end, then done. Resting: the last stretch.
int choreFrame(int f, int n) {
  if (endAt && (int32_t)(millis() - endAt) >= 0) {   // the last step's show is over: now its surprise
    endAt = 0;
    if (mode == WAIT && countPlace == place) { finish(); return 0; }   // 0: this frame is the new picture's first
  }
  if (mode != WAIT || !stepVideo(place)) return -1;
  static int dir = 1;
  JsonArray c = jobOf(place)["cuts"];
  int S = stepsOf(place), k = countPlace == place ? count : 0, lo = 0, hi = n - 1;
  if (doneAt == place || !choreReady(place)) lo = min(c[S] | 0, n - 1);
  else if (k == 0) hi = min(c[0] | 0, n - 1);
  else {
    int to = k >= S ? n - 1 : min(c[k] | 0, n - 1);
    if (f < to) return f + 1;
    if (k >= S) finish();
    return to;
  }
  if (f < lo || f > hi || lo == hi) return f < lo ? lo : hi;
  if (f >= hi) dir = -1; else if (f <= lo) dir = 1;
  return f + dir;
}

bool choreAfter() {
  if (!allDue) return false;
  allDue = false;
  int farm = max((int)placeAt(place).parent, 0);
  place = farm;                                   // the party plays over the yard, then the yard is home
  Serial.println("StoryPin: [chore] all done today");
  return startFx("farm-done", false);
}

// Sparkles circle everything that does something here (a way in, a surprise, a waiting job); a ready job's
// station also gets a breathing ring. Drawn over the clip, nothing stored.
static void twinkles(int cx, int cy, int rad, int seed) {
  for (int k = 0; k < 4; k++) {
    float a = millis() / 1400.0f + seed * 1.3f + k * 1.571f, tw = sinf(millis() / 260.0f + k * 2.1f + seed);
    fxStar(cx + (int)(rad * cosf(a)), cy + (int)(rad * .7f * sinf(a)), 4 + (k & 1), k & 1 ? 0xFFFF : 0xFEA0, 130 + (int)(110 * tw));
  }
}
void choreDraw(uint16_t *fb, int w, int h) {
  if (mode != WAIT || !storyReady) return;
  Place &p = placeAt(place);
  fxTarget(fb, w, h);
  if (place > 0) backDraw();
  flashDraw();
  if (doneAt != place && choreReady(place)) twinkles(233, 150, 70, 7);          // in a station: the job itself
  for (int i = 0; i < p.nz; i++) {
    Zone &z = p.z[i];
    if (z.x1 - z.x0 < 20 || choreAt(place)) continue;        // a hidden zone, or a job's own surprise zone
    int cx = (z.x0 + z.x1) / 2, cy = min((z.y0 + z.y1) / 2, h - 30);
    int to = z.go ? petGo(z.go) : -1;
    if (to < 0 && !z.fx.size()) continue;
    if (to > 0 && petLocked(to)) { petCrate(z.x0, z.y0, z.x1, z.y1, to); continue; }   // §2y: not here yet
    bool job = to >= 0 && choreAt(to), ready = job && choreReady(to);
    int m = petWorst(to);                                      // §2w: a heart on a happy tile, a cloud on a sad one
    petBadge(cx + (cx < w / 2 ? 30 : -30), z.y0 + 12, m);   // WHY: the tile's inner top corner; the outer one is off the round screen
    if (job && !ready) continue;                               // a resting job: no sparkle, so ready ones stand out
    twinkles(cx, cy, ready ? 44 : 34, i);
    if (to > 0 && petIsNew(to)) { twinkles(cx, cy, 58, i + 3); twinkles(cx, cy, 24, i + 5); }   // §2y: just moved in
    if (!ready) continue;
    float ph = (millis() % 1600) / 1600.0f * 6.283f + i;
    int r = 26 + (int)(6 * sinf(ph));
    uint16_t c = m == 0 ? 0x5D9F : 0xFEA0;                     // a sad pet's ring is blue
    fxRing(cx, cy, r, c, 190);
    fxRing(cx, cy, r + 2, c, 90);
  }
}

// REF: CONTRACTS §2p — the guide. After 2.5 s with no touch, sparkles act out the move the scene wants, so a
// child who cannot read yet sees what to do: a star that taps the spot, one that sweeps for a rub, a cluster
// that wobbles for a shake. Drawn over the clip; it stops at the first touch.
void guideDraw(uint16_t *fb, int w, int h) {
  static uint32_t quiet = 0;                      // WHY 6 s, after the voice: a hint at 2.5 s talked over a child still reading
  if (soundBusy()) quiet = millis();
  if (storyReady && mode == WAIT && place == 0) { homeHintDraw(fb, w, h); return; }   // home: the doors take turns
  if (!storyReady || millis() - lastTouch < 6000 || millis() - quiet < 5500) return;
  int x = 233, y = 150; const char *how = nullptr;
  if (mode == WAIT && doneAt == place) return;
  if (mode == WAIT && choreReady(place)) { if (stepsOf(place) && countPlace == place && count >= stepsOf(place)) return; how = howNow(place); }
  else if (!stageWants(x, y, how) || findMoreKind(how)) return;   // §2n v1.24: those draw their own hints
  y = constrain(y, 40, h - 40);
  fxTarget(fb, w, h);
  uint32_t t = millis();
  if (!strcmp(how, "rub")) {                        // back and forth through the spot, a fading tail behind
    for (int k = 0; k < 6; k++) {
      float ph = (t - k * 55) / 520.0f;
      fxDisc(x + (int)(78 * sinf(ph)), y + (int)(6 * sinf(ph * 2)), 9 - k, 0xFEA0, 210 - k * 34);
    }
    fxStar(x + (int)(78 * sinf(t / 520.0f)), y + (int)(6 * sinf(t / 260.0f)), 9, 0xFFFF, 255);
  } else if (!strcmp(how, "shake")) {               // the whole cluster jolts side to side, with motion marks
    int dx = (int)(26 * sinf(t / 90.0f)) * ((t / 900) % 2 ? 1 : 0);   // shake, rest, shake
    for (int k = 0; k < 6; k++) fxStar(x + dx + (int)(46 * cosf(k * 1.047f)), y + (int)(30 * sinf(k * 1.047f)), 6 + (k & 1) * 2, k & 1 ? 0xFFFF : 0xFEA0, 230);
    for (int k = 0; k < 3; k++) { fxDisc(x - 86 - k * 9, y - 12 + k * 12, 3, 0xFFFF, dx ? 190 : 60); fxDisc(x + 86 + k * 9, y - 12 + k * 12, 3, 0xFFFF, dx ? 190 : 60); }
  } else if (!strcmp(how, "hold")) {                // hold: a finger presses down and a ring fills round it
    float u = (t % 1600) / 1600.0f, p = min(1.0f, u / 0.8f);
    fxDisc(x, y, 22, 0xFFF4, u < 0.8f ? 170 : 60);
    for (int k = 0; k < (int)(36 * p); k++) { float a = -1.5708f + k * 0.1745f; fxDisc(x + (int)(46 * cosf(a)), y + (int)(46 * sinf(a)), 4, 0xFEA0, 230); }
  } else {                                          // tap: a star drops on the spot, a ring spreads from it
    float u = (t % 1100) / 1100.0f;
    if (u < .3f) fxStar(x, y - (int)(46 * (1 - u / .3f)), 10, 0xFFFF, 255);
    else { fxStar(x, y, 10, 0xFEA0, 255 - (int)(200 * (u - .3f) / .7f)); fxRing(x, y, 10 + (int)(44 * (u - .3f) / .7f), 0xFFFF, 230 - (int)(220 * (u - .3f) / .7f)); }
  }
}

void choreReset() {
  for (int i = 1; i < placeCount(); i++) if (choreAt(i)) storySetNum('j', placeAt(i).id, 0);
  storySetNum('a', "farm", 0);
  Serial.println("StoryPin: [chore] reset: every job ready");
}
