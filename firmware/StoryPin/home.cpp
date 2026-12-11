// The home world from /story.json's places: walk into a place (its walk-in clip on the way), tap a zone for
// its next surprise, tap the words or empty picture to step back out.
#include "acts.h"
#include "walk.h"
#include <LittleFS.h>
#include "board.h"
#include "alive.h"
#include "chores.h"
#include "homehint.h"
#include "cues.h"
#include "pets.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "wall.h"
#include "unpack.h"
#include "guest.h"

static const int16_t BAND_Y = 284;

static char said[48] = "";                         // the last line read aloud, for "tap the words to hear them again"
static void sounds(const char *s, const char *v) {   // a sound first, then the words read aloud
  bool hasS = s && s[0] && LittleFS.exists(s), hasV = v && v[0] && LittleFS.exists(v);
  if (hasV) strlcpy(said, v, sizeof said);
  if (hasS) soundPlay(s);
  if (hasV) { if (hasS) soundQueue(v); else soundPlay(v); cueVoice(v); }   // a paused line: its words as said (§2g)
}

static bool walked = false;

// While a place shows, the clips its zones lead to are unpacked ahead: each walk-in and the place it reaches.
void homePrefetch() {
  const char *paths[16];
  int n = 0;
  Place &p = placeAt(place);
  // GOT: a new list freed this place's own voice before the sound task took it: keep them until played.
  if (p.sound[0]) paths[n++] = p.sound;
  if (p.voice[0]) paths[n++] = p.voice;
  // Every phase of each walk-in (§2k), then all the place starts with: its clip, its sound, its voice.
  for (int i = 0; i < p.nz && n < 16; i++) {
    int to = p.z[i].go ? petGo(p.z[i].go) : -1;
    if (to < 0) continue;
    Place &q = placeAt(to);
    JsonArray ws = q.walks;
    if (ws.size()) { for (JsonObject w : ws) if (n < 13) paths[n++] = w["clip"]; }
    else if (q.walk[0] && n < 13) paths[n++] = q.walk;
    paths[n++] = q.clip;
    if (q.sound[0] && n < 16) paths[n++] = q.sound;
    if (q.voice[0] && n < 16) paths[n++] = q.voice;
  }
  unpackPrefetch(paths, n);
}                        // its sound already started with the walk-in clip

// Walk into a place: its loop, its words, its sound then its voice. quiet = coming back, no reading.
static bool restQuiet = false;
static int landsAt = 0;                            // §2k: the place loop starts here after a phased walk

// The place's words, sound and voice, once its first frame is on screen: the seam is one frame-time.
static void placeRest() {
  Place &p = placeAt(place);
  showPage(false);
  if (!restQuiet && place > 0) {
    // The voice of the line on show: a pet that grew or calls (§2w), else the job's line, else the place's own.
    const char *pv = petLineVoice(), *ps = petLineSound(), *v = pv && pv[0] ? pv : choreVoice(place);
    if (!v || !v[0]) v = p.voice;
    if (walked) { if (v[0] && LittleFS.exists(v)) { soundQueue(v); cueVoice(v); strlcpy(said, v, sizeof said); } }   // behind the bark
    else sounds(ps ? ps : p.sound, v);
  }
  walked = false;
  homePrefetch();
}

// Walk into a place: its loop, its words, its sound then its voice. quiet = coming back, no reading.
void enterPlace(int i, bool quiet) {
  place = i;
  mode = WAIT;
  page = 0;
  pending = -1;
  Place &p = placeAt(i);
  if (!quiet) placeDeal(i);                       // §2x: a new hand on each visit
  aliveSet(i > 0 ? storyPlaceObj(i)["alive"].as<JsonObject>() : JsonObject());   // §2t
  Serial.printf("StoryPin: [enterPlace] place=%s lands=%d\n", p.id, landsAt);
  if (i == 0) wallPlay();                         // home: whatever the wall shows (the countdown still or the loop)
  else if (!playClip(p.clip)) { place = 0; wallPlay(); }
  else if (landsAt > 0 && landsAt < (int)clip.n) frame = landsAt;
  else if (i > 0) { int f = choreStart(i); if (f > 0 && f < (int)clip.n) frame = f; }   // §2v
  landsAt = 0;
  if (place > 0) {                                // once: each call takes the next line
    const char *w = petGrew(i);                   // §2w: it grew overnight: that line first
    if (!w) w = choreWords(i);
    if (!w && !quiet) w = petNews(i);             // §2y: a map: somebody new has moved in
    if (!w && !quiet) w = petCall(i);             // a map: the pet that needs care most calls
    capText = w ? w : p.words;
  }
  restQuiet = quiet;
  stageAfterFirstFrame(placeRest);
}

static int walkTo = -1, walkAt = 0, walkLands = 0;
static const char *walkClip = nullptr;
static uint32_t walkAsked = 0;

// §2k: the loop goes on until its frame is the phase's `at`, then that phase's clip plays.
bool homeWalkDue() {
  if (walkTo < 0 || mode != WAIT || (int)frame != walkAt) return false;
  int to = walkTo;
  walkTo = -1;
  Serial.printf("StoryPin: [seam] phase at=%d waited=%ums lands=%d clip=%s\n", walkAt, (unsigned)(millis() - walkAsked), walkLands, walkClip);
  if (!playClip(walkClip)) { enterPlace(to); return true; }
  mode = REACT; pending = to; reactResume = false; landsAt = walkLands;
  walked = placeAt(to).sound[0] && LittleFS.exists(placeAt(to).sound);
  if (walked) soundPlay(placeAt(to).sound);
  return true;
}

static void fxPage() { showPage(false); }

// §2v: a line over the picture that is already there (a stepped job's video plays on): its words, a sound, its voice.
void placeSay(const char *words, const char *sound, const char *voice) {
  capText = words;
  showPage(false);
  sounds(sound, voice);
}
bool fxSay(const char *id) {
  JsonObject f = storyFx(id);
  if (f.isNull()) return false;
  Serial.printf("StoryPin: [fxSay] fx=%s\n", id);
  placeSay(storyStr(f["words"]), storyStr(f["sound"]), storyStr(f["voice"]));
  return true;
}

// A surprise: its clip once, its words, its sound then its voice. overChapter: return to the chapter after.
bool startFx(const char *id, bool overChapter) {
  JsonObject f = storyFx(id);
  if (f.isNull() || !playClip(storyStr(f["clip"]))) { Serial.printf("StoryPin: [startFx] fx=%s ok=no\n", id); return false; }
  if (overChapter && mode != BANNER && mode != REACT) back = mode;
  if (overChapter) reactResume = true;
  mode = REACT;
  pending = -1;
  capText = storyStr(f["words"]);
  Serial.printf("StoryPin: [startFx] fx=%s\n", id);
  stageAfterFirstFrame(fxPage);                    // the words with the surprise's first frame, not a frame before
  sounds(storyStr(f["sound"]), storyStr(f["voice"]));
  return true;
}

static void stepOut() { if (place > 0 && !choreAfter()) enterPlace(max((int)placeAt(place).parent, 0), true); }   // a stepped job's party waits for the way out

// Words: the home scene turns its page (countdown, hint); anywhere else they lead back out.
// Picture: the zone under the finger walks into a place or plays its next surprise.
// REF: CONTRACTS §2m "Tap the words to hear them" — in a place the words are never a control. WHY: a child who
// half-reads taps the words to have them read (Khan Academy Kids does this); it used to send them back out.
void homeHear() {
  if (said[0] && LittleFS.exists(said)) { soundPlay(said); cueVoice(said); Serial.printf("StoryPin: [home] hear again=%s\n", said); }
  else if (LittleFS.exists("/snd/tap1.wav")) soundPlay("/snd/tap1.wav");
}

void homeTap(int16_t x, int16_t y) {
  if (choreBack(x, y)) { stepOut(); return; }    // the way-back button, in every place
  if (y >= BAND_Y) {
    // REF: CONTRACTS §2l (v1.21) — in a game's or job's place the words are part of the picture. WHY: the back
    // arrow is the way out now, and taps on the words started nothing.
    if (place > 0 && choreTap(233, 142)) { Serial.println("StoryPin: [home] words tap: the place's move"); return; }
    if (place > 0) { homeHear(); return; }
    if (sleeps) { page = !page; if (place == 0) wallPlay(); }   // the countdown still and the home world, in turn
    showPage();
    return;
  }
  if (walkTo >= 0) return;                        // a phased walk is already on its way: nothing else until it lands
  if (place == 0 && homeStarHit(x, y)) {
    // WHY: a finished day's star skipped to the last scene; a replay should tell the whole story so far (2026-12-01).
    int c = stageChapter(); bool again = storyFound(c);
    Serial.printf("StoryPin: [home] the star: story so far=%d\n", (int)again);
    if (again) retellStart(); else openChapter(c);
    return;
  }
  if (choreTap(x, y)) return;                    // §2l: a job's place counts the tap itself
  Zone *z = placeHit(place, x, y);
  if (!z || (!z->go && !z->fx.size())) return;   // WHY: a miss is not "leave": a small child's stray tap threw them out of the room
  if (z->x1 - z->x0 < 400) choreFlash(z->x0, z->y0, z->x1, z->y1);   // the tile lights at once, before anything loads
  if (z->go) {
    int to = petGo(z->go);                        // §2w: a pet is found at the stage it has grown to
    if (to < 0 || petLockedTap(to)) return;       // §2y: not here yet: its line, and no way in
    placeAt(to).parent = place;
    walked = false;
    if (place == 0 && sleeps && page == 0) stageHandoverWords(placeAt(0).words);   // off the countdown: the home line
    seamStart("tap-to-walk");
    JsonArray ws = placeAt(to).walks;
    if (ws.size() && clip.n && !(place == 0 && guestToday())) {   // §2ad: a guest day has no walk-ins                       // §2k: wait for the next phase of the trot (at most 9 frames)
      int best = -1, bestD = 1 << 30;
      for (JsonObject w : ws) { int at = w["at"] | 0, d = (at - (int)frame + (int)clip.n) % (int)clip.n; if (d < bestD) { bestD = d; best = at; walkClip = w["clip"]; walkLands = w["lands"] | 0; } }
      walkTo = to; walkAt = best; walkAsked = millis();
      Place &q = placeAt(to);                       // the place, fully loaded before it starts: its sound and voice first
      const char *need[4] = {q.sound, q.voice, walkClip, q.clip};
      const char *list[4]; int n = 0;
      for (const char *p : need) if (p && p[0]) list[n++] = p;
      unpackPrefetch(list, n, true);
      return;
    }
    if ((place == 0 && guestToday()) || !playClip(placeAt(to).walk)) { enterPlace(to); return; }   // no walk-in clip: straight there
    mode = REACT; pending = to; reactResume = false;
    walked = placeAt(to).sound[0] && LittleFS.exists(placeAt(to).sound);
    if (walked) soundPlay(placeAt(to).sound);                    // the elf yips as the picture zooms in
    return;
  }
  const char *id = z->fx[z->next++ % z->fx.size()];
  if (id) { reactResume = false; startFx(id, false); }
}

// The magic button on the home scene: the first zone with surprises (the sky), else the middle.
void homeAction() {
  Place &p = placeAt(0);
  for (int i = 0; i < p.nz; i++)
    if (p.z[i].fx.size()) { homeTap((p.z[i].x0 + p.z[i].x1) / 2, (p.z[i].y0 + p.z[i].y1) / 2); return; }
  homeTap(233, 140);
}
