#include "story.h"
#include "guest.h"
#include "resume.h"
#include "caption.h"
#include "pin.h"
#include <LittleFS.h>
#include <Preferences.h>
#include <nvs.h>
#include "clock.h"

// WHY: internal RAM is kept for BLE and Wi-Fi; the story index lives in PSRAM.
struct PsramAlloc : ArduinoJson::Allocator {
  void *allocate(size_t n) override { return ps_malloc(n); }
  void deallocate(void *p) override { free(p); }
  void *reallocate(void *p, size_t n) override { return ps_realloc(p, n); }
};
static PsramAlloc alloc;
static JsonDocument doc(&alloc);
static Preferences sp;
static bool ok = false;
static const int MAX_PLACES = 72;                // a zoo: a map, its areas, an enclosure each, a quiz deck
static Place *places = nullptr;                  // WHY: in PSRAM with the index; 72 of them are too many for internal RAM
static int nPlaces = 0;

const char *storyStr(JsonVariantConst v) { const char *s = v.as<const char *>(); return s ? s : ""; }

static void loadPlaces() {
  nPlaces = 0;
  if (!places) places = (Place *)ps_calloc(MAX_PLACES, sizeof(Place));
  if (!places) return;
  for (JsonObject p : doc["places"].as<JsonArray>()) {
    if (nPlaces >= MAX_PLACES) break;
    Place &pl = places[nPlaces++];
    pl.id = storyStr(p["id"]); pl.clip = storyStr(p["clip"]); pl.words = storyStr(p["words"]); pl.voice = storyStr(p["voice"]);
    pl.walk = storyStr(p["walk"]); pl.sound = storyStr(p["sound"]); pl.music = storyStr(p["music"]); pl.spots = p["spots"]; pl.walks = p["walks"];
    pl.parent = -1; pl.nz = 0; if (nPlaces == 1) guestLoad(pl, p);   // §2ad: the home place's guest
    int deal = p["deal"] | 0, dealt = 0;          // §2x: a deck shows its first `deal` ways in; placeDeal changes them
    for (JsonObject z : p["zones"].as<JsonArray>()) {
      if (pl.nz >= 6) break;
      if (deal && z["go"].is<const char *>() && dealt++ >= deal) continue;
      Zone &zz = pl.z[pl.nz++];
      JsonArray r = z["rect"];
      zz.x0 = r[0] | 0; zz.y0 = r[1] | 0; zz.x1 = r[2] | 0; zz.y1 = r[3] | 0;
      zz.go = z["go"].as<const char *>();
      zz.fx = z["fx"].as<JsonArray>();
      zz.next = 0;
    }
  }
}

static void tidy();
bool storyLoad() {
  static bool opened = false;
  if (!opened) opened = sp.begin("charm", false);
  ok = false;
  nPlaces = 0;
  doc.clear();
  File f = LittleFS.open("/story.json", "r");
  if (!f) { Serial.println("StoryPin: [storyLoad] story=none"); return false; }
  size_t size = f.size();
  DeserializationError e = deserializeJson(doc, f);
  f.close();
  if (e || (doc["charm"] | 0) != 1) {
    Serial.printf("StoryPin: [storyLoad] ok=no error=%s charm=%d\n", e.c_str(), doc["charm"] | 0);
    doc.clear();
    return false;
  }
  loadPlaces();
  ok = true;
  tidy();
  pinChapter();                                    // a pin whose chapter is gone is cleared here
  JsonObject ui = doc["ui"];
  captionTheme(storyStr(ui["band"]), storyStr(ui["ink"]), storyStr(ui["dot"]), storyStr(ui["dim"]), ui["text"]["top"] | -1,
               ui["text"]["bottom"] | -1);
  Serial.printf("StoryPin: [storyLoad] title=\"%s\" bytes=%u chapters=%d places=%d fx=%u\n", storyTitle(), (unsigned)size,
                storyChapters(), nPlaces, (unsigned)doc["fx"].as<JsonObject>().size());
  return true;
}

bool storyOk() { return ok; }
const char *storyTitle() { return storyStr(doc["title"]); }
int storyChapters() { return ok ? doc["chapters"].as<JsonArray>().size() : 0; }
JsonObject storyChapter(int i) { return doc["chapters"][i]; }

int storyFindChapter(const char *id) {
  int n = storyChapters();
  for (int i = 0; i < n; i++) if (strcmp(storyStr(storyChapter(i)["id"]), id) == 0) return i;
  return -1;
}

// ---- the date ----
void storyDate(char *out, size_t n) {
  out[0] = 0;
  if (!clockOk()) return;
  time_t now = time(nullptr);
  struct tm t;
  localtime_r(&now, &t);
  strftime(out, n, "%Y-%m-%d", &t);
}

// ---- NVS state, keyed by a hash of the story title and the chapter or event ----
static uint32_t hashOf(const char *a) {
  uint32_t h = 2166136261u;
  for (const char *s = storyTitle(); *s; s++) h = (h ^ (uint8_t)*s) * 16777619u;
  h = (h ^ '|') * 16777619u;
  for (const char *s = a; *s; s++) h = (h ^ (uint8_t)*s) * 16777619u;
  return h;
}
static void key(char *k, char tag, const char *a) { snprintf(k, 12, "%c%08lx", tag, (unsigned long)hashOf(a)); }

// GOT (2026-11-24): the store filled up. A story left a number for every place, another story's were never
// cleared, and with no room left "days played" silently stayed at 0. So: when room runs low, everything that is
// not this story's goes. Another story's place in the tale survives for as long as there is room for it.
static void tidy() {
  size_t room = sp.freeEntries();
  if (room > 150) return;
  static uint32_t mine[220]; int n = 0;
  auto add = [&](const char *id) { if (n < 220) mine[n++] = hashOf(id); };
  for (const char *id : {"", "stars", "day", "days", "farm"}) add(id);
  for (int i = 0; i < storyChapters(); i++) { add(storyStr(storyChapter(i)["id"])); add(storyStr(storyChapter(i)["when"]["event"])); }
  for (int i = 0; i < nPlaces; i++) add(places[i].id);
  int gone = 0;
  for (int pass = 0; pass < 20; pass++) {
    char del[48][12]; int d = 0;
    nvs_iterator_t it = nullptr;
    for (esp_err_t r = nvs_entry_find("nvs", "charm", NVS_TYPE_ANY, &it); r == ESP_OK && d < 48; r = nvs_entry_next(&it)) {
      nvs_entry_info_t e; nvs_entry_info(it, &e);
      if (strlen(e.key) != 9) continue;                       // not one of ours (tag + 8 hex)
      uint32_t h = strtoul(e.key + 1, nullptr, 16); bool keep = false;
      for (int k = 0; k < n && !keep; k++) keep = mine[k] == h;
      if (!keep) strlcpy(del[d++], e.key, 12);
    }
    nvs_release_iterator(it);
    for (int k = 0; k < d; k++) sp.remove(del[k]);
    gone += d;
    if (d < 48) break;
  }
  Serial.printf("StoryPin: [storyLoad] store was low (%u free): cleared %d of other stories, now %u free\n", (unsigned)room, gone, (unsigned)sp.freeEntries());
}
static bool getFlag(char tag, const char *a) { char k[12]; key(k, tag, a); return sp.getBool(k, false); }
static void setFlag(char tag, const char *a) { char k[12]; key(k, tag, a); if (!sp.getBool(k, false)) sp.putBool(k, true); }
static const char *idOf(int i) { return storyStr(storyChapter(i)["id"]); }

bool storyFound(int i) { return getFlag('f', idOf(i)); }
void storySetFound(int i) { setFlag('f', idOf(i)); Serial.printf("StoryPin: [storySetFound] ch=%s\n", idOf(i)); }
void storyStartOver() { sp.clear(); Serial.println("StoryPin: [storyStartOver] progress cleared"); }
// REF: CONTRACTS §2ac — Gstart and Settings > More > Start over: every find, pet, job and dish gone; settings stay.
// Then a restart, so the first open plays the day's story from page one.
void storyFromTheTop(bool walk) {
  extern Preferences prefs;
  resumeForget();
  storyStartOver(); prefs.remove("act"); prefs.remove("pin"); prefs.remove("doorDate");
  storySetNum('s', "fresh", 1);                // the open right after does not use up the day's story (openToday)
  storySetNum('s', "top", walk ? 1 : 0); storySetNum('s', "clean", 1);   // v1.27: the first open walks from day 1; no resume
  Serial.printf("StoryPin: [start] from the top walk=%d; restarting\n", (int)walk); delay(200); ESP.restart();
}
void storyUnfind(int i) { for (char tag : {'f', 'h'}) { char k[12]; key(k, tag, idOf(i)); sp.remove(k); } Serial.printf("StoryPin: [storyUnfind] ch=%s\n", idOf(i)); }   // tests
bool storyHeard(int i) { return getFlag('h', idOf(i)); }
void storySetHeard(int i) { setFlag('h', idOf(i)); }

bool storyUnlock(const char *event) {
  setFlag('e', event);
  bool used = false;
  for (int i = 0; i < storyChapters(); i++) if (strcmp(storyStr(storyChapter(i)["when"]["event"]), event) == 0) used = true;
  Serial.printf("StoryPin: [storyUnlock] event=%s chapter=%s\n", event, used ? "yes" : "none");
  return used;
}

uint32_t storyNum(char tag, const char *a) { char k[12]; key(k, tag, a); return sp.getUInt(k, 0); }
// WHY 0 removes: unset reads as 0 anyway, and a reset that wrote a zero for every place filled the store.
void storySetNum(char tag, const char *a, uint32_t v) {
  char k[12]; key(k, tag, a);
  if (!v) { if (sp.isKey(k)) sp.remove(k); return; }
  if (!sp.putUInt(k, v)) Serial.printf("StoryPin: [story] could not keep %s (store full? %u free)\n", k, (unsigned)sp.freeEntries());
}

void storyRemember(int i) { char k[12]; key(k, 'l', ""); sp.putString(k, idOf(i)); }

bool storyChapterOpen(int i) {
  JsonObject w = storyChapter(i)["when"];
  if (w["date"].is<const char *>()) {
    char today[12];
    storyDate(today, sizeof today);
    return today[0] && strcmp(storyStr(w["date"]), today) <= 0;
  }
  if (w["after"].is<const char *>()) { int a = storyFindChapter(storyStr(w["after"])); return a >= 0 && storyFound(a); }
  if (w["event"].is<const char *>()) return getFlag('e', storyStr(w["event"]));
  return false;
}

int storyToday() {
  int best = -1, n = storyChapters();
  for (int i = 0; i < n; i++) if (storyChapterOpen(i)) best = i;
  if (best < 0 && !clockOk()) {                   // no clock: the chapter it was on last
    char k[12]; key(k, 'l', "");
    best = storyFindChapter(sp.getString(k, "").c_str());
  }
  return best;
}

// ---- the countdown ----
int storySleeps() {
  JsonObject c = doc["countdown"];
  int to = c.isNull() ? -1 : storyFindChapter(storyStr(c["to"]));
  const char *d = to >= 0 ? storyStr(storyChapter(to)["when"]["date"]) : "";
  if (!d[0] || !clockOk()) return 0;
  struct tm a = {}, b = {};
  time_t now = time(nullptr);
  localtime_r(&now, &a);
  a.tm_hour = 12; a.tm_min = a.tm_sec = 0; a.tm_isdst = -1;
  b.tm_year = atoi(d) - 1900; b.tm_mon = atoi(d + 5) - 1; b.tm_mday = atoi(d + 8); b.tm_hour = 12; b.tm_isdst = -1;
  long days = (long)((mktime(&b) - mktime(&a) + 43200) / 86400);
  return days > 0 ? (int)days : 0;
}

static String fill(const char *pattern, int n) {
  String s(pattern);
  char a[8], b[8];
  snprintf(a, sizeof a, "%02d", n);
  snprintf(b, sizeof b, "%d", n);
  s.replace("%02d", a);
  s.replace("%d", b);
  return s;
}

String storyCountdownWords(int sleeps) {
  String s = fill(storyStr(doc["countdown"]["words"]), sleeps);
  if (sleeps == 1) s.replace("sleeps", "sleep");
  return s;
}

String storyCountdownSign(int sleeps) {        // §2i: "" above countdown.max or with no sign
  JsonObject c = doc["countdown"];
  if (c.isNull() || sleeps < 1 || sleeps > (c["max"] | 45) || !c["sign"].is<const char *>()) return String();
  return fill(storyStr(c["sign"]), sleeps);
}

String storyCountdownScene(int sleeps) {        // §2i: one still per sleep; "" above countdown.max
  JsonObject c = doc["countdown"];
  if (c.isNull() || sleeps < 1 || sleeps > (c["max"] | 45) || !c["scene"].is<const char *>()) return String();
  return fill(storyStr(c["scene"]), sleeps);
}
JsonArray storyCountdownSignAt() { return doc["countdown"]["sign_at"]; }

String storyCountdownVoice(int sleeps) {
  JsonObject c = doc["countdown"];
  if (c.isNull() || sleeps < 1 || sleeps > (c["max"] | 45)) return String();
  return fill(storyStr(c["voice"]), sleeps);
}

// ---- places and surprises ----
int placeCount() { return nPlaces; }
JsonObject storyPlaceObj(int i) { return doc["places"][constrain(i, 0, max(nPlaces - 1, 0))]; }
Place &placeAt(int i) { return places[constrain(i, 0, max(nPlaces - 1, 0))]; }

int placeFind(const char *id) {
  for (int i = 0; i < nPlaces; i++) if (strcmp(places[i].id, id) == 0) return i;
  return -1;
}

Zone *placeHit(int place, int x, int y) {
  if (place < 0 || place >= nPlaces) return nullptr;
  Place &p = places[place];
  for (int i = 0; i < p.nz; i++) if (x >= p.z[i].x0 && x < p.z[i].x1 && y >= p.z[i].y0 && y < p.z[i].y1) return &p.z[i];
  Zone *near = nullptr;                           // WHY: a small finger lands beside the tile it meant; within NEAR px, the nearest one
  const int NEAR = 26; int best = NEAR * NEAR + 1;
  for (int i = 0; i < p.nz; i++) {
    Zone &z = p.z[i];
    if (z.x1 - z.x0 > 300 || z.y1 - z.y0 > 200) continue;   // a whole-picture zone has no edge to miss
    int dx = x < z.x0 ? z.x0 - x : x >= z.x1 ? x - z.x1 + 1 : 0, dy = y < z.y0 ? z.y0 - y : y >= z.y1 ? y - z.y1 + 1 : 0, d = dx * dx + dy * dy;
    if (d < best) { best = d; near = &z; }
  }
  return near;
}

// REF: CONTRACTS §2x — a deal. The places reached from here are a deck; its slots show the next `deal` of them each
// visit, in an order shuffled anew each time the deck has been through, so no two visits in a row match.
void placeDeal(int i) {
  if (i <= 0 || i >= nPlaces) return;
  JsonObject p = doc["places"][i];
  int N = p["deal"] | 0, D = 0;
  const char *deck[48];
  if (N <= 0) return;
  for (JsonObject z : p["zones"].as<JsonArray>()) { const char *g = z["go"].as<const char *>(); if (g && D < 48) deck[D++] = g; }
  if (D <= N) return;
  Place &pl = places[i];
  uint32_t at = storyNum('k', pl.id), seed = (at / D) * 2654435761u + 0x9E3779B9u;
  uint8_t order[48];
  for (int k = 0; k < D; k++) order[k] = k;
  for (int k = D - 1; k > 0; k--) { seed = seed * 1664525u + 1013904223u; int j = (seed >> 8) % (k + 1); uint8_t t = order[k]; order[k] = order[j]; order[j] = t; }
  int slot = 0;
  for (int k = 0; k < pl.nz; k++) if (pl.z[k].go) pl.z[k].go = deck[order[(at % D + slot++) % D]];
  storySetNum('k', pl.id, at + N);
  Serial.printf("StoryPin: [deal] place=%s hand=%lu of=%d first=%s\n", pl.id, (unsigned long)(at / N), D, pl.nz ? (pl.z[0].go ? pl.z[0].go : "") : "");
}

JsonObject storyFx(const char *id) { return doc["fx"][id]; }
JsonObject storyBanner() { return doc["banner"]; }
JsonObject storyDoor() { return doc["door"]; }
JsonArray storyCues(const char *voice) { return doc["cues"][voice]; }
