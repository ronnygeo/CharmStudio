#include "acts.h"
#include <LittleFS.h>
#include <Preferences.h>
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"
#include "cues.h"
#include "findmore.h"

extern Preferences prefs;
int act = 0;
bool revealed = false;
bool revealHold = false;
uint32_t revealAt = 0;                          // the act's found clip played: hold its last frame
static int finaleIdx = -1;

// The act's voice pattern with n for %d. WHY: story data is never used as a printf format.
void actVoice(char *out, size_t n, int k) {
  const char *pat = storyStr(actNow()["voice"]), *pc = strstr(pat, "%d");
  if (!pc) { strlcpy(out, pat, n); return; }
  snprintf(out, n, "%.*s%d%s", (int)(pc - pat), pat, k, pc + 2);
}

static JsonObject chap() { return storyChapter(cur); }
int actCount() { return cur < 0 ? 0 : chap()["acts"].as<JsonArray>().size(); }
JsonObject actNow() { return act < actCount() ? chap()["acts"][act].as<JsonObject>() : JsonObject(); }

// "c12|2026-12-12|2": progress counts only for the chapter and the day it was made on.
static void key(char *out, size_t n) {
  char d[12];
  storyDate(d, sizeof d);
  snprintf(out, n, "%s|%s|", storyStr(chap()["id"]), d);
}

void actRestore() {
  act = 0; revealed = false; finaleIdx = -1;
  if (!actCount() || preview) return;             // a walk-through starts each chapter from its first act
  char k[40];
  key(k, sizeof k);
  String s = prefs.getString("act", "");
  if (s.startsWith(k)) act = constrain(s.substring(strlen(k)).toInt(), 0, actCount());
  Serial.printf("StoryPin: [acts] ch=%s acts=%d at=%d\n", storyStr(chap()["id"]), actCount(), act);
}

static void save();
void actTestDone() { act = actCount(); save(); storySetFound(cur); Serial.printf("StoryPin: [acts] test: done at=%d\n", act); }

static void save() {
  if (preview) return;
  char k[48];
  key(k, sizeof k);
  snprintf(k + strlen(k), sizeof k - strlen(k), "%d", act);
  prefs.putString("act", k);
}

void actReveal(int16_t fx, int16_t fy) {
  JsonObject a = actNow();
  revealed = true; revealAt = millis();
  const char *fc = storyStr(a["found"]);
  revealHold = fc[0] && LittleFS.exists(fc) && playClip(fc);   // §2e: the find, drawn opening
  int pick = findChoice();                          // §2n v1.24: the second spot of a choice has its own line and voice
  if (pick == 1 && !strcmp(storyStr(a["find"]["how"]), "choice")) { fx = (int)(a["find"]["x2"] | 120) * 466 / 240; fy = (int)(a["find"]["y2"] | 70) * 466 / 240; } else pick = 0;
  tapfxStart(TAPFX_BURST, 6, fx, fy, fx, fy);
  if (LittleFS.exists("/snd/shing.wav")) soundPlay("/snd/shing.wav");
  capText = storyStr(pick ? a["reveal2"] : a["reveal"]);
  say(capText.c_str());
  char v[48];
  actVoice(v, sizeof v, (int)a["pages"].as<JsonArray>().size() + pick);
  if (v[0] && LittleFS.exists(v)) { soundQueue(v); cueVoice(v); }
  Serial.printf("StoryPin: [acts] reveal act=%d voice=%s clip=%d\n", act, v, revealHold);
}

void actNext(bool tapped) {
  if (!tapped && soundBusy()) { Serial.println("StoryPin: [acts] next held: the reveal is still speaking"); return; }   // WHY: never cut the reveal
  act = min(act + 1, actCount());
  revealed = false;
  save();
  Serial.printf("StoryPin: [acts] next at=%d of %d\n", act, actCount());
  openChapterAt(act);
}

bool actBack() {
  if (act == 0 || page > 0) return false;
  act--;
  revealed = false;
  save();
  openChapterAt(act);
  int n = actNow()["pages"].as<JsonArray>().size();
  if (n > 1) { page = n - 1; showPage(); }
  return true;
}

bool finaleStep() {
  JsonArray f = chap()["finale_fx"];
  while (finaleIdx >= 0 && finaleIdx < (int)f.size()) {
    const char *id = f[finaleIdx++];
    Serial.printf("StoryPin: [acts] finale fx=%s\n", id ? id : "?");
    if (id && startFx(id, true)) return true;
    int p = id ? placeFind(id) : -1;               // a place: its walk-in (or its scene) once, with its sound
    if (p >= 0 && playClip(placeAt(p).walk[0] ? placeAt(p).walk : placeAt(p).clip)) {
      mode = REACT; reactResume = true; pending = -1;
      if (placeAt(p).sound[0] && LittleFS.exists(placeAt(p).sound)) soundPlay(placeAt(p).sound);
      return true;
    }
  }
  bool played = finaleIdx > 0;
  finaleIdx = -1;
  if (!played) return false;
  // GOT: after the finale the chapter went to its done page silently, so the found line never played.
  reactResume = false;
  resume(back);
  narrate();
  return true;
}

bool finaleStart() {
  if (!(chap()["finale"] | false) || finaleIdx != -1) return false;
  if (soundBusy()) { frame = clip.n - 1; return true; }   // GOT: fireworks cut the music box: hold the found frame till it ends
  finaleIdx = 0;
  if (finaleStep()) return true;
  finaleIdx = -2;                                  // nothing to play: never again this visit
  return false;
}
