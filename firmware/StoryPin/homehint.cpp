// REF: CONTRACTS §2r — home hints. WHY (2026-11-26): a six-year-old looked at the home picture and did not know
// the elf and the workshop were doors. Now each one, in turn, shows a tap; the star shows when today's story waits.
#include "homehint.h"
#include "board.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"

// GOT: these spots follow the core's "home" scene as the charm draws it: the elf x 127-260 in front of the workshop.
static const int16_t SPOT[3][2] = {{190, 218}, {330, 186}, {233, 54}};
static const int STAR_R = 50;

static bool storyWaits() { int c = stageChapter(); return c >= 0 && !storyFound(c); }
bool homeStarHit(int16_t x, int16_t y) {
  int c = stageChapter();
  return c >= 0 && hypotf(x - SPOT[2][0], y - SPOT[2][1]) <= STAR_R;
}
static void arrow(int x, int y) {                  // a gold arrow pointing down, outlined white so it shows on any sky
  for (int d = 0; d <= 18; d++) for (int k = -(18 - d) - 2; k <= (18 - d) + 2; k++) fxBlend(x + k, y + d, 0xFFFF, 230);
  for (int d = 0; d <= 15; d++) for (int k = -(15 - d); k <= 15 - d; k++) fxBlend(x + k, y + d + 1, 0xFEA0, 255);
  for (int j = -14; j < 0; j++) for (int k = -6; k <= 6; k++) fxBlend(x + k, y + j, abs(k) > 4 ? 0xFFFF : 0xFEA0, 240);
}
void homeHintDraw(uint16_t *fb, int w, int h) {
  static uint32_t quiet = 0;
  if (soundBusy()) quiet = millis();
  fxTarget(fb, w, h);
  uint32_t t = millis();
  bool story = storyWaits();
  if (story) { int p = (int)(6 * sinf(t / 300.0f)); fxDisc(SPOT[2][0], SPOT[2][1], 34 + p, 0xFEA0, 110); fxRing(SPOT[2][0], SPOT[2][1], 40 + p, 0xFFF4, 160); }
  if (t - lastTouch < 2500 || t - quiet < 1200) return;   // WHY short: at home there is no voice to wait for after the first
  int n = story ? 3 : 2, k = (t / 1700) % n;
  float u = (t % 1700) / 1700.0f;
  int x = SPOT[k][0], y = SPOT[k][1];
  fxRing(x, y, 16 + (int)(54 * u), 0xFFFF, 230 - (int)(220 * u));
  fxDisc(x, y, 14, 0xFEA0, 190 - (int)(170 * u));
  if (k < 2) arrow(x, y - 74 - (int)(12 * fabsf(sinf(u * 9.42f))));   // three little bounces, then the next one
}
