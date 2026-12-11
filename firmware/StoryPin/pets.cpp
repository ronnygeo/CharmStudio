// REF: CONTRACTS §2w — pets. See pets.h.
#include "pets.h"
#include "alive.h"
#include "chores.h"
#include "clock.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"

static int grewInto = -1;                         // a stage reached just now: enterPlace greets it
static const char *lineVoice = nullptr, *lineSound = nullptr;

// Moods are read from flash, so each is kept for a second: the maps ask for many of them every frame.
static int8_t moodC[80]; static uint32_t moodAt[80];

static JsonObject jobOf(int i) { return storyPlaceObj(i)["chore"]; }
static JsonObject growOf(int i) { return jobOf(i)["grows"]; }
// WHY: the local day, so a pet grows overnight and not at midnight UTC (early evening at home).
static uint32_t today() { time_t now = time(nullptr); struct tm t; localtime_r(&now, &t); return (uint32_t)(t.tm_year * 366 + t.tm_yday + 1); }

// A stage is outgrown once its job has been done on `after` different days and a night has passed (0: done once).
static bool grown(int i) {
  JsonObject g = growOf(i);
  if (g.isNull()) return false;
  const char *id = placeAt(i).id;
  if (storyNum('g', id)) return true;
  if (!storyNum('n', id)) return false;
  uint32_t after = g["after"] | 1;
  if (after && (storyNum('c', id) < after || (clockOk() && storyNum('d', id) == today()))) return false;
  int to = placeFind(storyStr(g["into"]));
  if (to < 0) return false;
  storySetNum('g', id, 1);
  grewInto = to;
  Serial.printf("StoryPin: [pet] grew from=%s into=%s days=%lu\n", id, placeAt(to).id, (unsigned long)storyNum('c', id));
  return true;
}
static int before(int i) {                       // the stage that grows into this one; -1: none
  for (int k = 1; k < placeCount(); k++) { JsonObject g = growOf(k); if (!g.isNull() && placeFind(storyStr(g["into"])) == i) return k; }
  return -1;
}
int petGo(const char *id) {
  int i = placeFind(id);
  for (int k = 0; i > 0 && k < 8 && grown(i); k++) { int to = placeFind(storyStr(growOf(i)["into"])); if (to < 0) break; i = to; }
  return i;
}
bool petLive(int i) { if (petLocked(i) || grown(i)) return false; int b = before(i); return b < 0 || grown(b); }

// REF: CONTRACTS §2y — new arrivals. A pet with "arrives" stays away until that many jobs have been done in all
// (the story's star count, one per job finished). Then it is announced once from a map, and it never leaves.
static JsonObject comeOf(int i) { return jobOf(i)["arrives"]; }
static uint32_t stars() { return storyNum('s', "stars"); }
// REF: CONTRACTS §2aa — "arrives: day N": here on the Nth different day the child has played. The count goes up
// the first time each day anything asks.
static uint32_t playDays() {
  static uint32_t days = 0, readAt = 0;
  if (readAt && millis() - readAt < 2000) return days;
  readAt = millis() | 1;
  // WHY not "no clock = all open": the clock comes back, and games already played would shut again. The count only
  // ever goes up; with no clock it stands still, at two days at least.
  if (!clockOk()) { if (storyNum('s', "days") < 2) storySetNum('s', "days", 2); return days = storyNum('s', "days"); }
  uint32_t d = today();
  if (storyNum('s', "day") != d) { storySetNum('s', "day", d); storySetNum('s', "days", storyNum('s', "days") + 1); Serial.printf("StoryPin: [pet] play day=%lu\n", (unsigned long)storyNum('s', "days")); }
  return days = storyNum('s', "days");
}
static int daysLeft(int i) { int d = comeOf(i)["day"] | 0; return d ? max(0, d - (int)playDays()) : 0; }
int petDaysOpen(int i) { int d = comeOf(i)["day"] | 1; return max(0, (int)playDays() - d); }
bool petLocked(int i) {
  if (i <= 0 || i >= 80 || !choreAt(i)) return false;
  JsonObject a = comeOf(i);
  if (a.isNull()) return false;
  return (a["day"] | 0) ? daysLeft(i) > 0 : stars() < (uint32_t)(a["after"] | 1);
}
bool petIsNew(int i) { return choreAt(i) && !comeOf(i).isNull() && !petLocked(i) && !storyNum('n', placeAt(i).id); }
bool petLockedTap(int i) {
  if (!petLocked(i)) return false;
  JsonObject a = comeOf(i);
  Serial.printf("StoryPin: [pet] locked=%s stars=%lu of=%d\n", placeAt(i).id, (unsigned long)stars(), (int)(a["after"] | 1));
  placeSay(a["locked"].is<const char *>() ? storyStr(a["locked"]) : placeAt(place).words, "/snd/tap1.wav", storyStr(a["locked_voice"]));
  return true;
}
// An arrival nobody has announced yet, one or two steps below this map.
const char *petNews(int i) {
  if (choreAt(i)) return nullptr;
  int found = -1;
  auto look = [&](int j) { if (found < 0 && j > 0 && choreAt(j) && !comeOf(j).isNull() && !petLocked(j) && !storyNum('w', placeAt(j).id)) found = j; };
  Place &p = placeAt(i);
  for (int k = 0; k < p.nz && found < 0; k++) {
    int to = p.z[k].go ? petGo(p.z[k].go) : -1;
    if (to <= 0) continue;
    if (choreAt(to)) { look(to); continue; }
    Place &q = placeAt(to);
    for (int m = 0; m < q.nz; m++) if (q.z[m].go) look(petGo(q.z[m].go));
  }
  if (found < 0) return nullptr;
  storySetNum('w', placeAt(found).id, 1);
  Serial.printf("StoryPin: [pet] arrived=%s stars=%lu\n", placeAt(found).id, (unsigned long)stars());
  JsonObject a = comeOf(found);
  lineSound = "/snd/shing.wav";
  tapfxStart(TAPFX_BURST, 5, 233, 142, 233, 142);
  if (!a["words"].is<const char *>()) return nullptr;
  lineVoice = storyStr(a["voice"]);
  return storyStr(a["words"]);
}

void petCared(int i) {
  if (i >= 0 && i < 80) moodAt[i] = 0;
  if (choreGame(i)) return;                        // §2aa: play is not a job; presents come from looking after things
  storySetNum('s', "stars", stars() + 1);          // §2y: every job finished brings the next arrival closer
  if (growOf(i).isNull()) return;
  const char *id = placeAt(i).id;
  uint32_t day = clockOk() ? today() : 0;         // no clock: every time counts, so it still grows
  if (day && storyNum('d', id) == day) return;
  storySetNum('c', id, storyNum('c', id) + 1);
  storySetNum('d', id, day);
  Serial.printf("StoryPin: [pet] cared=%s days=%lu of=%d\n", id, (unsigned long)storyNum('c', id), (int)(growOf(i)["after"] | 1));
}

static int moodNow(int i) {
  if (!choreAt(i) || petLocked(i) || choreGame(i)) return -1;   // a game has no mood: no hearts, no badge
  uint32_t last = storyNum('j', placeAt(i).id), now = (uint32_t)time(nullptr);
  if (!clockOk() || last == 0 || now < last) return 2;   // new, or no clock: waiting, never sad
  uint32_t age = now - last, every = (uint32_t)(jobOf(i)["every"] | 180) * 60;
  if (!jobOf(i)["sad"].size()) return age < every ? 3 : 2;   // WHY: a story with no sad lines has no sad pets, ever
  uint32_t sad = (uint32_t)(jobOf(i)["sad_after"] | 36) * 3600;   // hours alone before it is sad; one heart for the last two thirds
  return age < every ? 3 : age < sad / 3 ? 2 : age < sad ? 1 : 0;
}
int petMood(int i) {
  if (i < 0 || i >= 80) return -1;
  if (!moodAt[i] || millis() - moodAt[i] > 1000) { moodC[i] = moodNow(i); moodAt[i] = millis() | 1; }
  return moodC[i];
}
int petWorst(int i) {
  if (i <= 0) return -1;
  if (choreAt(i)) return petMood(i);
  int worst = -1;
  Place &p = placeAt(i);
  for (int k = 0; k < p.nz; k++) { int m = p.z[k].go ? petMood(petGo(p.z[k].go)) : -1; if (m >= 0 && (worst < 0 || m < worst)) worst = m; }
  return worst;
}

const char *petLineVoice() { return lineVoice; }
const char *petLineSound() { return lineSound; }
const char *petGrew(int i) {
  lineVoice = lineSound = nullptr;
  if (grewInto != i) return nullptr;
  grewInto = -1;
  int b = before(i);
  Serial.printf("StoryPin: [pet] arrived=%s from=%s\n", placeAt(i).id, b >= 0 ? placeAt(b).id : "");
  JsonObject g = b >= 0 ? growOf(b) : JsonObject();
  lineSound = "/snd/shing.wav";
  tapfxStart(TAPFX_BURST, 5, 233, 142, 233, 142);
  if (!g["words"].is<const char *>()) return nullptr;
  lineVoice = storyStr(g["voice"]);
  return storyStr(g["words"]);
}
// The pet that has waited longest, one or two steps below this map, once it is down to one heart.
const char *petCall(int i) {
  if (choreAt(i) || !clockOk()) return nullptr;
  int best = -1; uint32_t bestAge = 0, now = (uint32_t)time(nullptr);
  auto look = [&](int j) {
    if (j <= 0 || !choreAt(j) || petMood(j) < 0 || petMood(j) > 1 || !jobOf(j)["call"].is<const char *>()) return;
    uint32_t age = now - storyNum('j', placeAt(j).id);
    if (age > bestAge) { bestAge = age; best = j; }
  };
  Place &p = placeAt(i);
  for (int k = 0; k < p.nz; k++) {
    int to = p.z[k].go ? petGo(p.z[k].go) : -1;
    if (to <= 0) continue;
    if (choreAt(to)) { look(to); continue; }
    Place &q = placeAt(to);
    for (int m = 0; m < q.nz; m++) if (q.z[m].go) look(petGo(q.z[m].go));
  }
  if (best < 0) return nullptr;
  Serial.printf("StoryPin: [pet] call=%s mood=%d hours=%lu\n", placeAt(best).id, petMood(best), (unsigned long)(bestAge / 3600));
  lineVoice = storyStr(jobOf(best)["call_voice"]);
  return storyStr(jobOf(best)["call"]);
}

// ---- drawing ----
static void heart(int cx, int cy, int s, uint16_t c, int a) {
  for (int y = -s; y <= s; y++) for (int x = -s; x <= s; x++) {
    float u = x * 1.25f / s, v = 0.3f - y * 1.25f / s, q = u * u + v * v - 1;
    if (q * q * q - u * u * v * v * v <= 0) fxBlend(cx + x, cy + y, c, a);
  }
}
static void cloud(int x, int y, int s, bool rain) {
  const uint16_t DARK = 0x6B90, MID = 0x8C94;         // WHY: slate, not white: a pale cloud vanished against a pale sky
  fxDisc(x - s, y + s / 3, s + 1, DARK, 255); fxDisc(x + s, y + s / 3, s + 1, DARK, 255); fxDisc(x, y - s / 3, s + s / 3 + 1, MID, 255); fxDisc(x, y + s / 2, s + 1, DARK, 255);
  if (!rain) return;
  for (int k = 0; k < 3; k++) { int f = (millis() / 6 + k * 43) % 130; fxDisc(x + (k - 1) * s, y + s + 6 + f * s / 30, max(3, s / 4), 0x3C9F, 255 - f); }
}
void petBadge(int x, int y, int mood) {
  if (mood == 3) { heart(x, y, 11, 0xFFFF, 235); heart(x, y, 8, 0xF9EB, 255); }
  else if (mood == 0) cloud(x, y, 8, true);
}

// Not here yet: the tile is a wrapped present, and a bar fills as the jobs are done. WHY a present and not a
// padlock: a lock says "not allowed"; a present says "this is coming for you".
void petCrate(int x0, int y0, int x1, int y1, int i) {
  for (int y = y0 + 3; y < y1 - 3; y++) for (int x = x0 + 3; x < x1 - 3; x++) fxBlend(x, y, 0x2124, 200);
  int cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 2, bob = (int)(2 * sinf(millis() / 500.0f + i));
  cy += bob;
  for (int y = cy - 12; y <= cy + 16; y++) for (int x = cx - 20; x <= cx + 20; x++) fxBlend(x, y, 0xD1E7, 255);   // the box, red
  for (int y = cy - 17; y < cy - 10; y++) for (int x = cx - 23; x <= cx + 23; x++) fxBlend(x, y, 0xE269, 255);   // its lid
  for (int y = cy - 17; y <= cy + 16; y++) for (int x = cx - 3; x <= cx + 3; x++) fxBlend(x, y, 0xFEA0, 255);     // the ribbon
  fxDisc(cx - 8, cy - 22, 8, 0xFEA0, 255); fxDisc(cx + 8, cy - 22, 8, 0xFEA0, 255); fxDisc(cx, cy - 19, 4, 0xFFF4, 255);   // the bow
  if (int left = daysLeft(i)) {                    // §2aa: one little moon for each sleep until it opens (three at most)
    left = min(left, 3);
    for (int k = 0; k < left; k++) { int mx = cx + (2 * k - left + 1) * 11, my = y1 - 12; fxDisc(mx, my, 9, 0xFFF4, 255); fxDisc(mx + 4, my - 2, 8, 0x2124, 255); }
    return;
  }
  uint32_t need = jobOf(i)["arrives"]["after"] | 1, have = min(stars(), need);
  int bw = x1 - x0 - 24, bx = x0 + 12, by = y1 - 14, fill = (int)(bw * have / need);
  for (int y = by; y < by + 6; y++) for (int x = bx; x < bx + bw; x++) fxBlend(x, y, x - bx < fill ? 0xFEA0 : 0x6B4D, 235);
}

static bool sadHere() { return mode == WAIT && place > 0 && jobOf(place)["sad"].size() && petMood(place) == 0; }
// A sad pet's picture: most of the colour gone, a little blue left. Its job brings the colour back.
void petTint(uint16_t *fb, int w, int h) {
  if (!storyReady || !sadHere()) return;
  for (uint16_t *p = fb, *e = fb + w * h; p < e; p++) {
    int c = *p, r = c >> 11, g = (c >> 6) & 31, b = c & 31, y = (2 * r + 5 * g + b) >> 3;
    r = (r + 3 * y) >> 2; g = (g + 3 * y) >> 2; b = min(31, ((b + 3 * y) >> 2) + 2);
    *p = (uint16_t)((r << 11) | (g << 6) | b);
  }
}
void petDraw(uint16_t *fb, int w, int h) {
  if (!storyReady || mode != WAIT || place <= 0) return;
  int m = petMood(place);
  if (m < 0) return;
  bool gentle = !jobOf(place)["sad"].size();
  if (gentle) m = choreHearts();                         // a gentle pet: the hearts fill as today's care is done
  static int was = -1, wasPlace = -1; static uint32_t popAt = 0;
  if (wasPlace == place && m > was) popAt = millis();       // cared for: the hearts jump
  was = m; wasPlace = place;
  fxTarget(fb, w, h);
  uint32_t since = millis() - popAt;
  for (int k = 0; k < 3; k++) {
    int s = 13 + (popAt && since < 700 && k < m ? (int)(6 * sinf(since / 700.0f * 3.1416f)) : 0), x = 404, y = 112 + k * 40;   // a column on the right: the top is the way back
    heart(x, y, s + 3, 0xFFFF, 230);
    if (k < m) heart(x, y, s, 0xF9EB, 255);
    else if (gentle) heart(x, y, s, 0xFDB8, 120);       // WHY: a dark empty heart reads as "unloved"; a pale one as "to fill"
    else heart(x, y, s, 0x4A8B, 255);
  }
  // GOT: a gentle pet's hearts start at none each visit, and that drew the sad cloud over it. Only a sad pet has one.
  if (sadHere()) { int x = w / 2, y = 120, ry = 60; aliveWhere(x, y, ry); cloud(x, constrain(y - ry - 26, 78, h - 80), 15, true); }
}

void petTest(const char *what) {
  uint32_t now = (uint32_t)time(nullptr);
  for (int i = 1; i < placeCount() && strcmp(what, "star") && strcmp(what, "day"); i++) {
    if (!choreAt(i)) continue;
    const char *id = placeAt(i).id;
    if (!strcmp(what, "new")) for (char t : {'j', 'n', 'c', 'd', 'g', 'w', 'b'}) storySetNum(t, id, 0);   // every pet as on day one, every game's best gone
    else if (!strcmp(what, "sad")) storySetNum('j', id, now - 2 * 86400);
    else if (!growOf(i).isNull() && petLive(i) && storyNum('n', id)) { storySetNum('c', id, growOf(i)["after"] | 1); storySetNum('d', id, 1); }
    moodAt[i] = 0;
  }
  if (!strcmp(what, "new")) { grewInto = -1; storySetNum('s', "stars", 0); storySetNum('s', "days", 0); storySetNum('s', "day", 0); }
  if (!strcmp(what, "day")) { storySetNum('s', "days", storyNum('s', "days") + 1); storySetNum('s', "day", today()); }   // tests: as if tomorrow had come
  if (!strcmp(what, "star")) storySetNum('s', "stars", stars() + 1);
  Serial.printf("StoryPin: [pet] test=%s stars=%lu\n", what, (unsigned long)stars());
}
