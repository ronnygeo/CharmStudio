// The home world's guest (CONTRACTS §2ad). A second drawn companion walks the home world on about 4 days in 10,
// picked from the date so a day stays the same. The story's own companion keeps its den, the story and the party.
// No walk-ins on guest days: those clips show the own companion. GOT: (d * golden) >> 15 nearly alternated; a full
// mix reads as random.
#include "guest.h"
#include <time.h>
#include "clock.h"

static const char *own[3], *visit[3];   // clip, words, voice
static Place *homeP = nullptr;
static bool on = false;

void guestLoad(Place &home, JsonObject p) {
  homeP = &home;
  own[0] = home.clip; own[1] = home.words; own[2] = home.voice;
  JsonObject g = p["guest"];
  visit[0] = storyStr(g["clip"]); visit[1] = storyStr(g["words"]); visit[2] = storyStr(g["voice"]);
  on = false;
}

static uint32_t mix(uint32_t h) { h ^= h >> 16; h *= 0x85ebca6b; h ^= h >> 13; h *= 0xc2b2ae35; h ^= h >> 16; return h; }

void guestPick() {
  bool want = false;
  if (homeP && visit[0][0] && clockOk()) {
    time_t now = time(nullptr); struct tm t; localtime_r(&now, &t);
    want = (mix((uint32_t)(t.tm_year * 366 + t.tm_yday + 1)) & 0xff) < 102;   // about 40%
  }
  if (want == on) return;
  on = want;
  homeP->clip = on ? visit[0] : own[0];
  homeP->words = on && visit[1][0] ? visit[1] : own[1];
  homeP->voice = on && visit[2][0] ? visit[2] : own[2];
  Serial.printf("StoryPin: [guest] home today=%s\n", on ? "guest" : "own");
}

bool guestToday() { return on; }
