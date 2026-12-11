#include "cues.h"
#include <LittleFS.h>
#include "caption.h"
#include "sound.h"
#include "story.h"

static String text, voice;
static int pg = 0, pgs = 1, shown = -1;
static bool live = false, heard = false;
static uint32_t askedAt = 0;

void cueSay(const char *t, int page, int pages) {
  text = t; pg = page; pgs = pages; live = false; shown = -1;
  captionDraw(t, page, pages);
}

static void finish(const char *why) {
  live = false;
  if (shown != -1) captionDraw(text.c_str(), pg, pgs, -1);
  Serial.printf("StoryPin: [cues] voice=%s done=%s\n", voice.c_str(), why);
}

void cueVoice(const char *path) {
  JsonArray c = storyCues(path);
  if (c.isNull() || !c.size() || !text.length() || !LittleFS.exists(path)) return;   // no cue: the words stay whole
  voice = path; live = true; heard = false; askedAt = millis(); shown = 0;
  captionDraw(text.c_str(), pg, pgs, 0);
  Serial.printf("StoryPin: [cues] voice=%s parts=%u\n", path, (unsigned)c.size());
}

const char *cueText(int &page, int &pages) { page = pg; pages = pgs; return text.c_str(); }

void cueLoop() {
  if (!live) return;
  uint32_t since;
  if (!soundPlaying(voice.c_str(), since)) {
    if (heard) finish("ended");                    // cut or over: the rest at once
    else if (millis() - askedAt > 4000) finish("never-started");
    return;
  }
  heard = true;
  JsonArray c = storyCues(voice.c_str());
  int want = 0;
  uint32_t ms = millis() - since;
  for (JsonArray p : c) if ((uint32_t)(p[0] | 0) <= ms) want = p[1] | 0;
  if ((uint32_t)(c[c.size() - 1][0] | 0) <= ms) want = -1;   // the last part reaches the end
  if (want == shown) return;
  shown = want;
  captionDraw(text.c_str(), pg, pgs, want);
  if (want == -1) { live = false; Serial.printf("StoryPin: [cues] voice=%s done=all ms=%u\n", voice.c_str(), (unsigned)ms); }
}
