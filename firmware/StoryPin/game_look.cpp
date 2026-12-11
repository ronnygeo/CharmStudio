// REF: CONTRACTS §2aa — the look of the day. Each day a game has been open it shows the next of four looks: a new
// sky behind it and one new thing in the game itself (a rainbow comet, bubbles, pancakes, a new tune). Look 0 is the
// game as it was the day it opened; then 1, 2, 3, and round again. WHY: one new game a day, and the old ones fresh too.
#include "games.h"
#include "pets.h"
#include "tapfx.h"

static int look = 0, forced = -1;
int gLook() { return look; }
void gLookSet(int k) { forced = k < 0 ? -1 : k % 4; Serial.printf("StoryPin: [game] look forced=%d\n", forced); }
int gameLookFor(int place) { return forced >= 0 ? forced : petDaysOpen(place) % 4; }
void gLookStart(int place) { look = gameLookFor(place); Serial.printf("StoryPin: [game] look=%d\n", look); }

static const uint16_t BOW[6] = {0xF8A6, 0xFD20, 0xFFE0, 0x47E8, 0x3D9F, 0xB25F};
uint16_t gRainbow(int k) { return BOW[((k % 6) + 6) % 6]; }
void gHeart(int cx, int cy, int r, uint16_t c) {
  gBall(cx - r / 2, cy - r / 4, r / 2 + 1, c); gBall(cx + r / 2, cy - r / 4, r / 2 + 1, c);
  for (int y = 0; y <= r; y++) { int half = r - y; for (int x = -half; x <= half; x++) fxBlend(cx + x, cy - r / 8 + y, c, 255); }
  gBall(cx - r / 2, cy - r / 2, max(2, r / 6), 0xFFFF);
}
void gPresent(int cx, int cy, int r, uint16_t box, uint16_t ribbon) {
  gBar(cx - r, cy - r + r / 3, 2 * r, 2 * r - r / 3, box); gBar(cx - r - 2, cy - r + r / 3 - 2, 2 * r + 4, r / 2, box);   // box and lid
  gBar(cx - r / 5, cy - r + r / 3 - 2, max(2, r * 2 / 5), 2 * r - r / 3 + 2, ribbon);
  fxRing(cx - r / 3, cy - r, max(3, r / 3), ribbon, 255); fxRing(cx + r / 3, cy - r, max(3, r / 3), ribbon, 255);    // the bow
}

// The sky of the day, painted into the backdrop once a round (games.cpp backdrop): clear of the score and the way back.
void gLookSky() {
  // WHY at the rim, mid-height (2026-11-26): up top they sat behind the tray, the lanterns and the cushion.
  if (look == 0) {                                 // a little constellation at the right rim, a warm glow over the hill
    static const int16_t SX[5] = {398, 420, 406, 428, 396}, SY[5] = {200, 222, 246, 266, 282};
    for (int k = 0; k < 4; k++) for (int j = 1; j < 8; j++) fxBlend(SX[k] + (SX[k + 1] - SX[k]) * j / 8, SY[k] + (SY[k + 1] - SY[k]) * j / 8, 0xFFF4, 70);
    for (int k = 0; k < 5; k++) { fxDisc(SX[k], SY[k], 9, 0xFFF4, 60); fxStar(SX[k], SY[k], 5 + k % 2 * 2, 0xFFF4, 230); }
    for (int x = 0; x < G_W; x++) for (int y = 1; y <= 36; y++) fxBlend(x, gGround(x) - y, 0xB38F, 34 * (36 - y) / 36);
  } else if (look == 1) {                          // a soft moon at the left rim
    fxDisc(40, 236, 50, 0xFFF4, 60); gBall(40, 236, 24, 0xEF7B); gBall(40, 236, 22, 0xFFF4);
    gBall(32, 229, 5, 0xE71A); gBall(48, 244, 4, 0xE71A); gBall(43, 225, 2, 0xE71A);
  } else if (look == 2) {                          // the northern lights: soft ribbons of green and pink
    for (int x = 0; x < G_W; x++) for (int b = 0; b < 3; b++) {
      int y0 = 128 + b * 26 + (int)(18 * sinf(x / 52.0f + b * 1.7f)), h = 22 + (int)(10 * sinf(x / 31.0f + b));
      uint16_t c = b == 1 ? 0xF9B7 : b ? 0x2FF7 : 0x47EB;
      for (int y = 0; y < h; y++) fxBlend(x, y0 + y, c, (b == 1 ? 46 : 64) * (h - y) / h);
    }
  } else if (look == 3) {                          // a ringed planet, high on the right
    const int px = 420, py = 236;                  // a ringed planet at the right rim
    for (int k = 0; k < 2; k++) for (int a = 0; a < 360; a += 2) { float t = a * 0.01745f; fxBlend(px + (int)((40 + k * 4) * cosf(t)), py + (int)((10 + k * 2) * sinf(t)), 0xFEA0, sinf(t) > 0 ? 220 : 90); }
    gBall(px, py, 20, 0xFD20); gBar(px - 17, py - 4, 34, 5, 0xFE60, 160); gBar(px - 14, py + 6, 28, 4, 0xE4A6, 140);
    for (int a = 0; a < 180; a += 2) { float t = a * 0.01745f; fxBlend(px + (int)(41 * cosf(t)), py + (int)(11 * sinf(t)), 0xFEA0, 230); }
  }
}
