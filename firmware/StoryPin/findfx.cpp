// REF: CONTRACTS §2n — hold and closer. WHY (2026-11-26): 44 of 51 finds were "tap three times"; these two make a
// find feel like doing something: pressing a button down, walking up to a wall.
#include "findfx.h"
#include "board.h"
#include "stage.h"
#include "tapfx.h"
#include "findmore.h"

static const int BAND = 284, HOLD_MS = 1100;
static float scale = 1, want = 1; static int16_t cx = 233, cy = 142;
static uint32_t holdAt = 0; static bool counted = false; static int16_t hx = 0, hy = 0;
static uint16_t *tmp = nullptr, *last = nullptr;   // last: the picture as it was shown, for the cross-fade
static bool fadeArm = false; static uint32_t fadeAt = 0;
static const uint32_t FADE_MS = 340;

// WHY a fade (2026-11-26): a page that cut straight to the next scene felt like a slideshow; this melts it over.
void findReset() { findMoreReset(); scale = want = 1; holdAt = 0; counted = false; fadeArm = last != nullptr; }
void findCloser(int16_t x, int16_t y, int k, int need) {
  cx = x; cy = y; want = 1 + 0.7f * k / max(need, 1);
  Serial.printf("StoryPin: [find] closer k=%d of %d scale=%.2f\n", k, need, want);
}
void findLoop() {
  findMoreLoop();
  int x, y; const char *how;
  if (!stageWants(x, y, how) || strcmp(how, "hold")) { holdAt = 0; counted = false; return; }
  int16_t fx, fy;
  if (!touchFinger(fx, fy) || fy >= BAND) { holdAt = 0; counted = false; return; }   // let go: the next hold may count
  if (counted) return;
  // REF: CONTRACTS §2n (v1.21) — a hold anywhere on the picture counts; the ring still marks the spot.
  if (!holdAt) { holdAt = millis() | 1; hx = x; hy = y; return; }
  if (millis() - holdAt < HOLD_MS) return;
  counted = true; holdAt = 0;
  Serial.println("StoryPin: [find] hold done");
  stageMove("hold");
}

void findApply(uint16_t *fb, int w, int h) {
  if (h == BAND && (scale != 1 || want != 1)) {
    scale += (want - scale) * 0.18f; if (fabsf(want - scale) < 0.004f) scale = want;
    if (!tmp) tmp = (uint16_t *)ps_malloc(466 * BAND * 2);
    if (tmp && scale > 1.001f) {                   // about the spot, so the spot stays under the finger
      memcpy(tmp, fb, w * h * 2);
      int32_t inv = (int32_t)(65536 / scale);
      for (int y = 0; y < h; y++) {
        int sy = constrain(cy + (((y - cy) * inv) >> 16), 0, h - 1);
        const uint16_t *s = tmp + sy * w; uint16_t *d = fb + y * w;
        int32_t sx = (cx << 16) + (0 - cx) * inv;
        for (int x = 0; x < w; x++, sx += inv) d[x] = s[constrain(sx >> 16, 0, w - 1)];
      }
    }
  }
  if (h == BAND && w == 466) {                     // the cross-fade, then keep a copy for the next one
    if (!last) last = (uint16_t *)ps_malloc(466 * BAND * 2);
    if (last) {
      if (fadeArm) { fadeArm = false; fadeAt = millis() | 1; }
      uint32_t e = fadeAt ? millis() - fadeAt : FADE_MS;
      if (e < FADE_MS) {
        uint32_t a = 32 - e * 32 / FADE_MS;            // how much of the old picture is left, out of 32
        for (int i = 0; i < w * h; i++) {
          uint32_t o = last[i], n = fb[i];
          uint32_t r = ((o >> 11) * a + (n >> 11) * (32 - a)) >> 5, g = (((o >> 5) & 63) * a + ((n >> 5) & 63) * (32 - a)) >> 5, b = ((o & 31) * a + (n & 31) * (32 - a)) >> 5;
          fb[i] = (uint16_t)(r << 11 | g << 5 | b);
        }
      } else { fadeAt = 0; memcpy(last, fb, w * h * 2); }
    }
  }
  if (holdAt && h == BAND) {                       // the ring fills round the spot while the finger stays
    fxTarget(fb, w, h);
    float p = min(1.0f, (millis() - holdAt) / (float)HOLD_MS);
    int n = (int)(36 * p);
    for (int k = 0; k < n; k++) { float a = -1.5708f + k * 0.1745f; fxDisc(hx + (int)(46 * cosf(a)), hy + (int)(46 * sinf(a)), 5, 0xFEA0, 255); }
    fxDisc(hx, hy, 20 + (int)(10 * p), 0xFFF4, 60 + (int)(120 * p));
  }
  findMoreDraw(fb, w, h);
}
