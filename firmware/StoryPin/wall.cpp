#include "wall.h"
#include <LittleFS.h>
#include "spv.h"
#include "stage.h"
#include "story.h"

static uint16_t *sign = nullptr;
static String shown, shownScene;                   // the sign on screen and its still, for `now`
const char *wallSign() { return shownScene.length() && shownScene == clipPath ? shown.c_str() : ""; }
static int cap = 0;

static bool countdown() {
  String scene = storyCountdownScene(sleeps), s = storyCountdownSign(sleeps);
  JsonArray at = storyCountdownSignAt();
  if (!scene.length() || !s.length() || at.size() != 4 || !LittleFS.exists(scene) || !LittleFS.exists(s)) return false;
  int x = at[0] | 0, y = at[1] | 0, w = at[2] | 0, h = at[3] | 0;
  if (w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > 466 || y + h > 466) return false;
  if (w * h > cap) { free(sign); sign = (uint16_t *)ps_malloc(w * h * 2); cap = sign ? w * h : 0; }
  if (!sign || !jpegLoad(s.c_str(), sign, w, h)) return false;
  if (!playClip(scene.c_str())) return false;
  spvSign(sign, x, y, w, h);                       // after playClip, which clears it for every other clip
  shown = s; shownScene = scene;
  Serial.printf("StoryPin: [wall] countdown sleeps=%d scene=%s sign=%s at=%d,%d,%d,%d\n", sleeps, scene.c_str(), s.c_str(), x, y, w, h);
  return true;
}

void wallPlay() {
  spvSign(nullptr, 0, 0, 0, 0);
  shown = "";
  if (place == 0 && sleeps && page == 0 && countdown()) return;
  if (!playClip(placeAt(place).clip)) playFallback();
}
