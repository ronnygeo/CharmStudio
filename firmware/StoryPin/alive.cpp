// REF: CONTRACTS §2t — living photos. See alive.h.
#include "chores.h"
#include "alive.h"
#include "stage.h"
#include "tapfx.h"

static const int W = 466, H = 284;
static bool on = false, anyAlive = false;
static int cx, cy, rx, ry;                       // the animal, in picture pixels
static uint8_t kind = 0, air = 0;                // kind 0 breathe, 1 bob, 2 glow; air 0 none, 1 pollen, 2 dust, 3 water, 4 bubbles
static uint8_t wx[W], wy[H];                     // how much each column and row moves with the body (0-255)

void aliveSet(JsonObject a) {
  on = !a.isNull();
  if (!on) return;
  anyAlive = true;
  cx = (int)(a["x"] | 120) * W / 240; cy = (int)(a["y"] | 86) * W / 240;
  rx = max(8, (int)(a["rx"] | 60) * W / 240); ry = max(8, (int)(a["ry"] | 36) * W / 240);
  const char *m = a["mode"] | "breathe", *r = a["air"] | "none";
  kind = !strcmp(m, "bob") ? 1 : !strcmp(m, "glow") ? 2 : 0;
  air = !strcmp(r, "pollen") ? 1 : !strcmp(r, "dust") ? 2 : !strcmp(r, "water") ? 3 : !strcmp(r, "bubbles") ? 4 : 0;
  // Columns: full in the middle of the animal, easing to nothing just past its sides.
  for (int x = 0; x < W; x++) { float u = fabsf(x - cx) / (rx * 1.2f); wx[x] = u >= 1 ? 0 : (uint8_t)(255 * cosf(u * 1.5708f) * cosf(u * 1.5708f)); }
  // Rows. Breathe: nothing at the feet, most at the back, easing out above it. Bob: the whole animal together.
  int feet = cy + ry, top = cy - ry;
  for (int y = 0; y < H; y++) {
    float v;
    if (kind == 1) { float u = fabsf(y - cy) / (ry * 1.5f); v = u >= 1 ? 0 : cosf(u * 1.5708f); }
    else if (y >= feet) v = 0;
    else if (y >= top) v = (float)(feet - y) / (feet - top);
    else { float u = (float)(top - y) / (ry * 0.6f); v = u >= 1 ? 0 : 1 - u; }
    wy[y] = (uint8_t)(255 * v);
  }
  Serial.printf("StoryPin: [alive] at=%d,%d size=%d,%d mode=%s air=%s\n", cx, cy, rx, ry, m, r);
}

// Each screen pixel takes its colour from a slightly moved place in the photo: the camera drift for all of it,
// plus the body's rise where the animal is. Fixed-point throughout: 132,000 pixels, ten times a second.
bool aliveApply(uint16_t *fb, const uint16_t *src, int w, int h) {
  if (w != W || h != H) return false;
  bool full = on && kind != 2 && mode == WAIT, drift = full || (on && mode == WAIT) || (anyAlive && mode == REACT);
  if (!drift) return false;
  uint32_t t = millis();
  float zoom = 1.045f + 0.012f * sinf(t / 7000.0f * 6.2832f);
  int32_t inv = (int32_t)(65536.0f / zoom);                         // source step per screen pixel, 16.16
  int32_t px = (int32_t)(4.0f * sinf(t / 9000.0f * 6.2832f) * 65536), py = (int32_t)(2.5f * cosf(t / 11000.0f * 6.2832f) * 65536);
  int32_t x0 = (W / 2) * 65536 - (W / 2) * inv + px, y0 = (H / 2) * 65536 - (H / 2) * inv + py;
  // The body: up to ~2.4% taller at the top of the breath; a bob is a few pixels up and down.
  float s = sinf(t / 3400.0f * 6.2832f);
  int32_t amp = full ? (int32_t)((kind == 1 ? 3.2f : 0.048f * ry) * s * 256) : 0;   // pixels, 8.8
  for (int y = 0; y < H; y++) {
    int sy = (y0 + y * inv) >> 16;
    int32_t rowAmp = (amp * wy[y]) >> 8;                            // 8.8
    uint16_t *d = fb + y * W;
    int32_t sx = x0;
    if (!rowAmp) {
      const uint16_t *r = src + constrain(sy, 0, H - 1) * W;
      for (int x = 0; x < W; x++, sx += inv) d[x] = r[constrain(sx >> 16, 0, W - 1)];
    } else {
      for (int x = 0; x < W; x++, sx += inv) {
        int yy = sy + ((rowAmp * wx[x]) >> 16);
        d[x] = src[constrain(yy, 0, H - 1) * W + constrain(sx >> 16, 0, W - 1)];
      }
    }
  }
  return true;
}

bool aliveWhere(int &x, int &y, int &r) { if (!on) return false; x = cx; y = cy; r = ry; return true; }

static uint32_t hsh(uint32_t i) { i *= 2654435761u; i ^= i >> 15; i *= 2246822519u; return i ^ (i >> 13); }

void aliveDraw(uint16_t *fb, int w, int h) {
  if (!on || mode != WAIT || w != W || h != H) return;
  fxTarget(fb, w, h);
  uint32_t t = millis();
  if (kind == 2 && choreWhole()) {                                  // the egg: a slow warm glow, until it cracks (§2v)
    float s = 0.5f + 0.5f * sinf(t / 2200.0f * 6.2832f);
    fxDisc(cx, cy, rx + (int)(10 * s), 0xFEC0, 40 + (int)(55 * s));
    for (int k = 0; k < 4; k++) fxStar(cx + (int)((rx + 18) * cosf(t / 1900.0f + k * 1.571f)), cy + (int)((ry + 10) * sinf(t / 1900.0f + k * 1.571f)), 5, 0xFFFF, 120 + (int)(100 * s));
  }
  for (int k = 0; k < 12 && air; k++) {
    uint32_t a = hsh(k * 7 + air * 131), b = hsh(k * 13 + 5);
    float ph = t / 1000.0f + (a & 255) / 40.0f;
    int al = 90 + (int)(80 * sinf(ph * 1.7f + k));
    if (air == 1) {                                                 // pollen: pale, drifting right and a little up
      int x = (int)((a % W) + t * (6 + (b % 7)) / 1000) % W, y = 60 + (int)(b % 190) + (int)(8 * sinf(ph));
      fxDisc(x, y, 2, 0xFFF4, al);
    } else if (air == 2) {                                          // dust: warm, low, quicker
      int x = (int)((a % W) + t * (10 + (b % 12)) / 1000) % W, y = 150 + (int)(b % 120) + (int)(5 * sinf(ph * 1.3f));
      fxDisc(x, y, 2 + (k & 1), 0xE5D0, al - 30);
    } else if (air == 3) {                                          // water: glints that wink on the surface
      int x = (int)(a % W), y = 170 + (int)(b % 100);
      if (sinf(ph * 2.3f) > 0.55f) { fxDisc(x, y, 2, 0xFFFF, 200); fxDisc(x + 5, y, 1, 0xFFFF, 150); fxDisc(x - 5, y, 1, 0xFFFF, 150); }
    } else {                                                        // bubbles: rising, wobbling
      int y = H - (int)(((b % H) + t * (14 + (a % 10)) / 1000) % H), x = (int)(a % W) + (int)(6 * sinf(ph * 2));
      fxRing(x, y, 3 + (k % 3), 0xDFFF, al);
    }
  }
}
