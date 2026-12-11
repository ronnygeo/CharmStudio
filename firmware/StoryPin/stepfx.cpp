// REF: CONTRACTS §2v — see stepfx.h. WHY in code, not a video: a clip per step cost too much room on the charm.
#include "stepfx.h"
#include "tapfx.h"
#include <algorithm>

enum Kind { SF_NONE, SF_CRUNCH, SF_PANT, SF_FETCH, SF_WHISK, SF_CUT };
static const char *NAMES[] = {"", "crunch", "pant", "fetch", "whisk", "cut"};
static const uint16_t LEN[] = {0, 1000, 1500, 1600, 1300, 1300};
static Kind kind = SF_NONE;
static uint32_t t0 = 0;
static int16_t cx, cy;
static const uint16_t BISCUIT = 0xDD2B, CHIP = 0x6A04, BALL = 0xE2A7, GOLD = 0xFEA0, CREAM = 0xFFBB, PINK = 0xFB33, WHITE = 0xFFFF;

void stepfxStart(const char *name, int16_t x, int16_t y) {
  kind = SF_NONE;
  for (int k = 1; k <= SF_CUT; k++) if (name && !strcmp(name, NAMES[k])) kind = (Kind)k;
  if (kind == SF_NONE) return;
  t0 = millis() | 1; cx = x; cy = y;
  Serial.printf("StoryPin: [stepfx] start=%s at=%d,%d\n", name, x, y);
}
bool stepfxActive() { return kind != SF_NONE && millis() - t0 < LEN[kind]; }

static float ease(float u) { return u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u); }
// A filled shape by rows: the five-point star (cookie) and the heart.
static void star5(int x, int y, int r, uint16_t c, int a) {
  float px[10], py[10];
  for (int k = 0; k < 10; k++) { float an = -1.5708f + k * 0.6283f, q = k & 1 ? r * 0.45f : r; px[k] = x + q * cosf(an); py[k] = y + q * sinf(an); }
  for (int yy = y - r; yy <= y + r; yy++) {
    float xs[10]; int n = 0;
    for (int k = 0; k < 10; k++) { int j = (k + 1) % 10; if ((py[k] <= yy) != (py[j] <= yy)) xs[n++] = px[k] + (yy - py[k]) * (px[j] - px[k]) / (py[j] - py[k]); }
    std::sort(xs, xs + n);
    for (int i = 0; i + 1 < n; i += 2) for (int xx = (int)xs[i]; xx <= (int)xs[i + 1]; xx++) fxBlend(xx, yy, c, a);
  }
}
static void heart(int x, int y, int s, uint16_t c, int a) {
  fxDisc(x - s / 2, y, s * 6 / 10, c, a); fxDisc(x + s / 2, y, s * 6 / 10, c, a);
  for (int r = 0; r <= s * 13 / 10; r++) { int half = s * 11 / 10 - r * 11 / 13; for (int k = -half; k <= half; k++) fxBlend(x + k, y + s / 4 + r, c, a); }
}

static void crunch(uint32_t t) {                  // a biscuit flies in from the bowl side, then three bites and crumbs
  if (t < 450) {
    float u = t / 450.0f, x = cx - 150 + 150 * u, y = cy + 120 - 114 * u - 480 * u * (1 - u);   // an arc up and in
    fxDisc((int)x, (int)y, 23, 0xB409, 255); fxDisc((int)x, (int)y, 20, BISCUIT, 255); for (int k = 0; k < 3; k++) fxDisc((int)x - 8 + k * 8, (int)y - 5 + (k & 1) * 10, 3, CHIP, 255);
    return;
  }
  int bites = min(3, (int)((t - 450) / 160) + 1), r = 20 - bites * 6;
  if (r > 0) { fxDisc(cx, cy + 6, r, BISCUIT, 255); fxDisc(cx + r / 2, cy + 4, 2, CHIP, 255); }
  float s = (t - 450) / 1000.0f;
  for (int k = 0; k < 10; k++) {                  // crumbs: out, then down, fading
    float vx = ((k * 37) % 19 - 9) * 14.0f, vy = -80 - (k * 23) % 60;
    int a = 255 - (int)(255 * (t - 450) / 550.0f);
    fxDisc(cx + (int)(vx * s), cy + 6 + (int)(vy * s + 900 * s * s), 4 - (k & 1), BISCUIT, max(a, 0));
  }
}
static void pant(uint32_t t) {                    // hearts float up from the pet, one after another, wobbling
  for (int k = 0; k < 5; k++) {
    int tk = (int)t - k * 170; if (tk < 0 || tk > 900) continue;
    float u = tk / 900.0f;
    int x = cx - 40 + k * 20 + (int)(14 * sinf(u * 9 + k)), y = cy - 30 - (int)(130 * u), s = 8 + (int)(8 * ease(u * 3));
    heart(x, y, s, k & 1 ? PINK : 0xF9A9, u > .6f ? (int)(255 * (1 - u) / .4f) : 255);
  }
}
static void fetch(uint32_t t) {                   // a ball thrown high from the corner lands in its mouth: sparkles
  if (t < 1000) {
    for (int g = 4; g >= 0; g--) {
      float u = max(0.0f, (t - g * 35) / 1000.0f), x = 420 - (420 - cx) * u, y = 300 + (cy - 300) * u - 620 * u * (1 - u);   // up high (never off the top), then down
      if (g) fxDisc((int)x, (int)y, 13 - g * 2, BALL, 110 - g * 20);
      else { fxDisc((int)x, (int)y, 15, BALL, 255); fxDisc((int)x - 5, (int)y - 5, 4, WHITE, 200); fxRing((int)x, (int)y, 9, CREAM, 150); }
    }
    return;
  }
  float u = (t - 1000) / 600.0f;
  fxDisc(cx, cy + 4, 15, BALL, 255); fxDisc(cx - 5, cy - 1, 4, WHITE, 200);
  for (int k = 0; k < 8; k++) { float an = k * 0.785f; int r = 20 + (int)(70 * ease(u)); fxStar(cx + (int)(r * cosf(an)), cy + (int)(r * sinf(an)), 7, k & 1 ? WHITE : GOLD, 255 - (int)(220 * u)); }
}
static void whisk(uint32_t t) {                   // flour puffs whirl round the bowl, a sparkle leading them
  float u = t / 1300.0f, an = u * 12.6f;
  for (int k = 0; k < 10; k++) {
    float a2 = an - k * 0.42f; int r = 30 + (int)(40 * u);
    fxDisc(cx + (int)(r * cosf(a2)), cy + (int)(r * 0.6f * sinf(a2)), 13 - k / 2, WHITE, (int)((245 - k * 18) * (1 - u * u)));
  }
  fxStar(cx + (int)((30 + 40 * u) * cosf(an)), cy + (int)((30 + 40 * u) * 0.6f * sinf(an)), 9, GOLD, 255);
}
static void cut(uint32_t t) {                     // a star cookie pops out of the dough and floats up
  if (t < 300) fxRing(cx, cy, 10 + (int)(t / 4), WHITE, 220 - (int)(t * 0.7f));   // a puff of flour
  float pop = t < 220 ? ease(t / 220.0f) * 1.25f : t < 380 ? 1.25f - 0.25f * ease((t - 220) / 160.0f) : 1.0f;
  int y = cy - (t > 450 ? (int)(70 * ease((t - 450) / 850.0f)) : 0), a = t > 900 ? 255 - (int)(255 * (t - 900) / 400.0f) : 255;
  int r = (int)(28 * pop);
  star5(cx, y, r + 6, WHITE, a); star5(cx, y, r + 2, 0xB409, a); star5(cx, y, r, BISCUIT, a);
  fxStar(cx + r, y - r, 6, WHITE, a);
}

void stepfxDraw(uint16_t *fb, int w, int h) {
  if (!stepfxActive()) return;
  fxTarget(fb, w, h);
  uint32_t t = millis() - t0;
  switch (kind) {
    case SF_CRUNCH: crunch(t); break;
    case SF_PANT: pant(t); break;
    case SF_FETCH: fetch(t); break;
    case SF_WHISK: whisk(t); break;
    case SF_CUT: cut(t); break;
    default: break;
  }
}
