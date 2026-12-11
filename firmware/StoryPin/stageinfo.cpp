// What the stage shows, for the status line, the music channel and the magic layer.
#include "acts.h"
#include "dayset.h"
#include "stage.h"
#include "story.h"
#include "unpack.h"
#include "cues.h"
#include "spv.h"

const char *stageModeName() {
  if (daySetting) return "day";
  if (updating) return "update";
  if (settings) return "settings";
  switch (mode) {
    case WAIT: return place > 0 ? "place" : "home";
    case HUNT: return "hunt";
    case FOUND: return "found";
    case DONE: return "done";
    case BANNER: return "banner";
    default: return "place";
  }
}

const char *stageMusic() {
  if (!storyReady && mode != BANNER) return "";
  switch (mode) {
    case BANNER: return storyStr(storyBanner()["music"]);
    case WAIT: return placeAt(place).music;
    case REACT: return nullptr;
    default: {
      JsonObject a = mode == HUNT ? actNow() : JsonObject();
      return cur < 0 ? "" : !a.isNull() && a["music"].is<const char *>() ? storyStr(a["music"]) : storyStr(storyChapter(cur)["music"]);
    }
  }
}

JsonArray stageSpots() {
  if (mode == WAIT) return placeAt(place).spots;
  if (cur < 0) return JsonArray();
  JsonObject a = mode == HUNT ? actNow() : JsonObject();
  return a.isNull() ? storyChapter(cur)["spots"].as<JsonArray>() : a["spots"].as<JsonArray>();
}

// [seam]: from a tap or a walk's last frame to the next clip's first frame on screen.
static uint32_t seamAt = 0;
static const char *seamWhat = "";
void seamStart(const char *what) { seamAt = micros(); seamWhat = what; }
void seamLog() {
  if (seamAt) Serial.printf("StoryPin: [seam] %s ms=%.1f prefetch=%d\n", seamWhat, (micros() - seamAt) / 1000.0f, prefetchOn);
  seamAt = 0;
}

// The clip on show, copied (a caller's path may be a stack buffer), and when it started: for `now`.
static char clipBuf[64];
const char *clipPath = clipBuf;
uint32_t clipAt = 0;
// Every clip that opens drops the countdown's sign: only the wall puts it back, after its own still opens.
// GOT: the sign stayed set and was blitted onto the banner after a wake.
void clipNote(const char *path) { strlcpy(clipBuf, path ? path : "", sizeof clipBuf); clipAt = millis(); spvSign(nullptr, 0, 0, 0, 0); }

// §2h: leaving a full-screen clip for a band clip, the words band is drawn in the same pass as that clip's first
// frame, so the picture never sits above the full clip's leftover lower half. A walk off the countdown page shows
// the home line (handoverWords); anything else redraws the words last asked for.
static const char *handoverWords = nullptr;
void stageHandoverWords(const char *w) { handoverWords = w; }
void stageHandover(bool pageComing) {
  if (!spvHandover()) return;
  spvHandoverDone();
  int pg, of;
  const char *t = cueText(pg, of);
  if (pageComing) t = "(the page's own)";
  else if (handoverWords) { say(handoverWords); t = handoverWords; handoverWords = nullptr; }
  else cueSay(t, pg, of);
  Serial.printf("StoryPin: [handover] full-to-band clip=%s words=\"%.32s\"\n", clipPath, t);
}
