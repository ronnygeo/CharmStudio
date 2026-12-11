// REF: CONTRACTS §2ab (v1.26) — the cooking class's new tools (sieve, whisk, kneaded dough, a cracking egg), the elf's
// chef look (hat, lantern, eyes that follow the food) and the oven's light. All drawn by code (cook_kit.h).
#include "cook_kit.h"
#include "games.h"
#include "tapfx.h"

static const uint16_t STEEL = RGB(214, 220, 232), STEEL_D = RGB(132, 138, 152), WOOD = RGB(186, 128, 70);
static void thick(int x0, int y0, int x1, int y1, int r, uint16_t c) {
  int n = max(1, (int)(hypotf(x1 - x0, y1 - y0) / 3));
  for (int k = 0; k <= n; k++) gBall(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, r, c);
}

void sieve(int x, int y, float jig) {
  x += (int)jig;
  thick(x + 78, y, x + 150, y - 22, 5, WOOD);                     // the handle
  eFill(x, y + 6, 78, 26, RGB(60, 40, 30), 70);                   // its shadow on the bowl
  eFill(x, y, 74, 20, STEEL_D, 150);                              // the mesh, see-through
  for (int i = -66; i <= 66; i += 9) for (int j = -16; j <= 16; j++) if ((float)(i * i) / 5476 + (float)(j * j) / 400 < 1) fxBlend(x + i, y + j, STEEL, 200);
  for (int j = -16; j <= 16; j += 6) for (int i = -72; i <= 72; i++) if ((float)(i * i) / 5476 + (float)(j * j) / 400 < 1) fxBlend(x + i, y + j, STEEL, 160);
  eRing(x, y, 80, 23, 5, STEEL); eFill(x - 40, y - 15, 22, 3, RGB(255, 255, 255), 160);
}
void powder(float p, uint32_t ms) {                               // ms: since the last shake (the snow falls for 0.9 s)
  if (p > 0) {
    int rx = 26 + (int)(70 * p), ry = 6 + (int)(10 * p), cy = BOWL_Y + 4 - (int)(8 * p);
    eFill(BOWL_X, cy + 3, rx + 4, ry + 2, mix565(ck.r->sift, RGB(150, 120, 90), 0.25f), 160);
    eFill(BOWL_X, cy, rx, ry, ck.r->sift); eFill(BOWL_X - rx / 3, cy - ry / 3, rx / 3, max(2, ry / 3), RGB(255, 255, 255), 120);
  }
  if (ms >= 900) return;
  for (int k = 0; k < 18; k++) {
    int fall = (int)((ms / 4 + k * 37) % 80), x = BOWL_X - 64 + (k * 41) % 128 + (int)(4 * sinf(ms / 90.0f + k));
    fxDisc(x, BOWL_Y - 70 + fall, 3, ck.r->sift, (int)(230 * (1 - ms / 900.0f)));
  }
}
void whisk(int x, int y, float a) {
  int tx = x + (int)(40 * a);
  thick(tx + 30, y - 150, x + 6, y - 62, 6, WOOD);
  for (int k = 0; k < 3; k++) eRing(x + (int)(4 * a), y - 26, 8 + k * 9, 38, 3, k == 1 ? STEEL : STEEL_D);
}
void froth(float p, uint32_t ms) {
  int n = (int)(4 + 22 * p);
  for (int k = 0; k < n; k++) {
    float a = k * 2.39996f; int r = (int)(sqrtf((float)k / 26) * 86);
    int x = BOWL_X + (int)(r * cosf(a)), y = BOWL_Y + 5 + (int)(r * 0.17f * sinf(a)) - (int)(2 * sinf(ms / 160.0f + k));
    fxDisc(x, y, 3 + (k % 3), RGB(255, 252, 240), 200);
    fxBlend(x - 1, y - 1, RGB(255, 255, 255), 255);
  }
}
void doughBall(float p, float squish, int dx) {
  int cx = 233 + dx / 3, cy = 312, rx = (int)(74 * (1 + 0.32f * squish)), ry = (int)(54 * (1 - 0.28f * squish));
  uint16_t c = ck.r->raw, lump = mix565(c, RGB(150, 100, 60), 0.25f);
  eFill(cx, cy + 10, rx + 6, ry / 2, RGB(90, 50, 30), 90);
  eFill(cx, cy + 4, rx, ry, mix565(c, RGB(120, 76, 44), 0.3f)); eFill(cx, cy, rx, ry, c);
  int lumps = (int)(6 * (1 - p));                                 // lumpy at first, smooth once it is kneaded
  for (int k = 0; k < lumps; k++) { float a = k * 1.9f; eFill(cx + (int)(rx * 0.5f * cosf(a)), cy + (int)(ry * 0.45f * sinf(a)), 14, 9, lump, 150); }
  if (squish > 0.2f) for (int s : {-1, 1}) for (int k = 0; k < 3; k++) fxDisc(cx + s * (rx + 10 + k * 9), cy - 10 + k * 8, 5, RGB(255, 255, 255), (int)(160 * squish));
  eFill(cx - rx / 3, cy - ry / 3, rx / 3, max(3, ry / 4), RGB(255, 255, 255), 80 + (int)(60 * p));
}
void eggCrack(int x, int y, float s, float wob) {
  x += (int)(5 * wob);
  const uint16_t SH = RGB(240, 216, 176);
  eFill(x, y + (int)(4 * s), (int)(23 * s), (int)(30 * s), mix565(SH, RGB(120, 80, 50), 0.2f)); eFill(x, y + (int)(4 * s), (int)(20 * s), (int)(27 * s), SH);
  int px = x - (int)(20 * s), py = y;
  for (int k = 1; k <= 6; k++) { int nx = x - (int)(20 * s) + (int)(k * 40 * s / 6), ny = y + ((k & 1) ? -(int)(5 * s) : (int)(4 * s)); thick(px, py, nx, ny, 1, RGB(110, 70, 40)); px = nx; py = ny; }
  fxDisc(x - (int)(8 * s), y - (int)(10 * s), (int)(7 * s), RGB(255, 255, 255), 200);
}
void eggSplit(int x, int y, float u, uint16_t yolk) {
  const uint16_t SH = RGB(240, 216, 176);
  for (int s : {-1, 1}) {
    int hx = x + s * (int)(10 + 34 * u), hy = y - (int)(16 * u);
    eFill(hx, hy, 16, 14, SH); eFill(hx, hy - 6, 13, 6, RGB(255, 250, 238));
  }
  int yy = y + (int)(70 * u * u);
  eFill(x, yy, 16, 10, RGB(255, 253, 245), 230); gBall(x, yy - 2, 9, yolk); fxBlend(x - 3, yy - 5, RGB(255, 255, 255), 255);
}

static int lookX = 233, lookY = 300;
void elfLook(int x, int y) { lookX = x; lookY = y; }
void elfLantern(int x, int y, float wag, float glow, uint32_t ms) {   // the elf's lantern, held up beside the head
  float a = sinf(ms / (wag > 0.5f ? 90.0f : 260.0f)) * (0.3f + 0.5f * wag);
  int bx = x + 24, by = y + 20, tx = x + 46 + (int)(6 * a), ty = y - 26 - (int)(4 * fabsf(a));
  thick(bx, by, tx, ty + 8, 4, RGB(106, 67, 38));
  fxDisc(tx, ty, 12 + (int)(8 * glow), RGB(255, 212, 60), 90 + (int)(110 * glow)); gBall(tx, ty, 7, RGB(255, 232, 120));
  gBar(tx - 6, ty - 10, 12, 3, RGB(90, 58, 32)); gBar(tx - 6, ty + 7, 12, 3, RGB(90, 58, 32));
}
void elfChefHat(int x, int y) {
  gBar(x - 17, y - 36, 34, 9, RGB(250, 250, 246)); gBar(x - 17, y - 29, 34, 2, RGB(210, 210, 220));
  gBall(x - 11, y - 42, 10, RGB(250, 250, 246)); gBall(x + 11, y - 42, 10, RGB(250, 250, 246)); gBall(x, y - 50, 12, RGB(255, 255, 255));
}
void elfEyes(int x, int y, int, int, uint32_t ms) {
  if (ms % 3400 < 140) { gBar(x - 15, y - 7, 9, 3, RGB(34, 34, 40)); gBar(x + 6, y - 7, 9, 3, RGB(34, 34, 40)); return; }
  int dx = constrain((lookX - x) / 40, -2, 2), dy = constrain((lookY - y) / 40, -2, 2);
  for (int s : {-1, 1}) { gBall(x + s * 11, y - 6, 5, RGB(250, 250, 250)); gBall(x + s * 11 + dx, y - 6 + dy, 4, RGB(34, 34, 40)); fxBlend(x + s * 11 + dx - 1, y - 8 + dy, RGB(255, 255, 255), 255); }
}
void ovenGlow(float t, uint32_t ms) {
  float pulse = 0.85f + 0.15f * sinf(ms / 140.0f);
  fxDisc(233, 300, 70 + (int)(20 * t), RGB(255, 140, 50), (int)((50 + 70 * t) * pulse));
  fxDisc(233, 300, 36 + (int)(16 * t), RGB(255, 214, 130), (int)((40 + 70 * t) * pulse));
}
void lights(uint32_t ms) {
  static const uint16_t BULB[4] = {RGB(255, 90, 80), RGB(110, 220, 120), RGB(255, 210, 70), RGB(110, 170, 255)};
  for (int k = 0; k < 8; k++) {
    int x = 72 + k * 46, y = 100 + (x - 233) * (x - 233) / 900, a = (int)(70 + 90 * sinf(ms / 180.0f + k * 1.3f));
    if (a > 0) fxDisc(x, y, 20, BULB[k & 3], a);
  }
}
