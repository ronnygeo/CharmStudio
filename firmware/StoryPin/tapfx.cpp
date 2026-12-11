#include "tapfx.h"

static TapFx kind = TAPFX_RIPPLE;
static int step = 0;
static int16_t tx, ty, gx = -1, gy = -1;
static uint32_t at = 0, len = 0;
static uint16_t *buf = nullptr;
static int W, H;

void fxTarget(uint16_t *fb, int w, int h) { buf = fb; W = w; H = h; }

static const char *NAME[] = {"ring", "burst", "ripple"};

void tapfxStart(TapFx k, int s, int16_t x, int16_t y, int16_t fx, int16_t fy) {
  kind = k; step = s; tx = x; ty = y; gx = fx; gy = fy;
  at = millis();
  len = k == TAPFX_RING ? 900 : k == TAPFX_BURST ? 900 : 500;
  Serial.printf("StoryPin: [tapfx] kind=%s step=%d at=%d,%d find=%d,%d\n", NAME[k], s, x, y, fx, fy);
}

bool tapfxActive() { return at && millis() - at < len; }

static int16_t hx = -1, hy = -1;
void tapfxHold(int16_t x, int16_t y) { hx = x; hy = y; }

static int16_t mx = -1, my = -1;
static volatile float mlevel = -1;
void tapfxMeter(int16_t x, int16_t y, float level) { mx = x; my = y; mlevel = level; }

// RGB565 (little-endian in memory, as JPEGDEC writes it) blended toward c by a/255.
static int16_t *trackLo = nullptr, *trackHi = nullptr;
void fxTrack(int16_t *lo, int16_t *hi) { trackLo = lo; trackHi = hi; }
void fxBlend(int x, int y, uint16_t c, int a) {
  if (!buf || x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (trackLo) { int s = y >> 4; if (x < trackLo[s]) trackLo[s] = x; if (x > trackHi[s]) trackHi[s] = x; }
  uint16_t &d = buf[y * W + x];
  if (a >= 255) { d = c; return; }                // solid: games draw whole shapes this way
  int r = (d >> 11) & 31, g = (d >> 5) & 63, b = d & 31;
  r += (((c >> 11) & 31) - r) * a / 255; g += (((c >> 5) & 63) - g) * a / 255; b += ((c & 31) - b) * a / 255;
  d = r << 11 | g << 5 | b;
}

void fxDisc(int cx, int cy, int rad, uint16_t c, int a) {   // soft: full at the centre, none at the rim
  // WHY (2026-11-30): one division per disc, not per pixel, and each row only as wide as the circle
  int r2 = rad * rad; if (r2 <= 0) return;
  int32_t k = ((int32_t)a << 16) / r2;
  for (int y = -rad; y <= rad; y++) {
    int half = (int)sqrtf((float)(r2 - y * y));
    for (int x = -half; x <= half; x++) { int d2 = x * x + y * y; if (d2 <= r2) fxBlend(cx + x, cy + y, c, (int)((k * (r2 - d2)) >> 16)); }
  }
}

// WHY: white or pale gold over a noon sky is a smudge; on a bright picture a sparkle is deep gold with a dark edge.
static const uint16_t DEEP = 0xFCA0, EDGE = 0x8A40;        // (255,148,0) and (139,72,0)
static bool pale1(int x, int y) {
  if (!buf || x < 0 || y < 0 || x >= W || y >= H) return false;
  uint16_t d = buf[y * W + x];
  return (((d >> 11) & 31) * 616 + ((d >> 5) & 63) * 600 + (d & 31) * 232) >> 8 > 150;   // luma 0..255
}
bool fxPale(int x, int y) { return pale1(x, y) + pale1(x - 5, y) + pale1(x + 5, y) + pale1(x, y - 5) + pale1(x, y + 5) >= 3; }

void fxRing(int cx, int cy, int rad, uint16_t c, int a) {
  int n = max(24, rad * 3);                        // WHY: 24 + rad/2 left big rings as dots 6-10 px apart
  for (int i = 0; i < n; i++) {
    float t = i * 6.2832f / n;
    int x = cx + (int)(rad * cosf(t)), y = cy + (int)(rad * sinf(t));
    uint16_t k = pale1(x, y) ? DEEP : c;
    fxBlend(x, y, k, a); fxBlend(x + 1, y, k, a); fxBlend(x, y + 1, k, a);
  }
}

void fxStar(int cx, int cy, int s, uint16_t c, int a) {   // a small four-point sparkle
  bool pale = fxPale(cx, cy);
  if (pale) {
    for (int i = -s; i <= s; i++) { int f = a * (s + 1 - abs(i)) / (s + 1) * 3 / 4;
      fxBlend(cx + i, cy - 1, EDGE, f); fxBlend(cx + i, cy + 1, EDGE, f); fxBlend(cx - 1, cy + i, EDGE, f); fxBlend(cx + 1, cy + i, EDGE, f); }
    c = DEEP; a = a + 70 > 255 ? 255 : a + 70;
  }
  for (int i = -s; i <= s; i++) { int f = a * (s + 1 - abs(i)) / (s + 1); fxBlend(cx + i, cy, c, f); fxBlend(cx, cy + i, c, f); }
}

static const uint16_t GOLD = 0xF656, WHITE = 0xFFFF;       // (240,200,176)-ish and white

void tapfxDraw(uint16_t *fb, int w, int h) {
  fxTarget(fb, w, h);
  if (hx >= 0) { float p = 0.5f + 0.5f * sinf(millis() / 400.0f); fxDisc(hx, hy, 16 + (int)(6 * p), GOLD, 90 + (int)(80 * p)); }
  if (mlevel >= 0 && mx >= 0) {                  // the keyhole: a ring of sparkles, wider and brighter as the voice is heard
    float l = mlevel, t = millis() / 300.0f;
    fxDisc(mx, my, 8 + (int)(10 * l), GOLD, 80 + (int)(150 * l));
    for (int i = 0; i < 8; i++) { float a = i * 0.785f + t; int r = 14 + (int)(40 * l);
      fxStar(mx + (int)(r * cosf(a)), my + (int)(r * sinf(a)), 3 + (int)(3 * l), i & 1 ? WHITE : GOLD, 120 + (int)(135 * l)); }
  }
  if (!tapfxActive()) return;
  float t = (millis() - at) / (float)len;              // 0..1
  int fade = (int)(255 * (1 - t));
  if (kind == TAPFX_RIPPLE) {
    int r = 6 + (int)(30 * t);
    fxRing(tx, ty, r, WHITE, fade * 2 / 3);
    for (int i = 0; i < 6; i++) { float a = i * 1.0472f + t * 2; fxStar(tx + (int)(r * cosf(a)), ty + (int)(r * sinf(a)), 3, GOLD, fade); }
    return;
  }
  if (kind == TAPFX_RING && t < 0.67f) fxRing(tx, ty, 8 + (int)(90 * t / 0.67f), WHITE, (int)(220 * (1 - t / 0.67f)));
  if (gx < 0) return;
  float grow = kind == TAPFX_RING ? 1.0f : 1.3f + 0.2f * (step - 2);
  float pulse = kind == TAPFX_RING ? sinf(t * 3.1416f) : 0.6f + 0.4f * sinf(t * 18.85f);
  int wig = kind == TAPFX_RING ? (int)(4 * sinf(t * 31.4f)) : 0;
  int rad = (int)((12 + 6 * pulse) * grow);
  fxDisc(gx + wig, gy, rad, GOLD, (int)(200 * pulse * (t < 0.8f ? 1 : (1 - t) * 5)));
  if (kind == TAPFX_BURST)
    for (int i = 0; i < 12; i++) {
      float a = i * 0.5236f + step * 0.26f, d = (10 + 100 * t) * grow;
      fxStar(gx + (int)(d * cosf(a)), gy + (int)(d * sinf(a)), 4, i & 1 ? WHITE : GOLD, fade);
    }
}
