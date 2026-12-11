// REF: CONTRACTS §2ab — the cooking class's kitchen and the things in it, drawn by code (see cook_kit.h).
#include "cook_kit.h"
#include "games.h"
#include "tapfx.h"

uint16_t mix565(uint16_t a, uint16_t b, float t) {
  t = constrain(t, 0.0f, 1.0f);
  int r = (a >> 11) + (int)(((b >> 11) - (a >> 11)) * t), g = ((a >> 5) & 63) + (int)((((b >> 5) & 63) - ((a >> 5) & 63)) * t), bl = (a & 31) + (int)(((b & 31) - (a & 31)) * t);
  return (uint16_t)(r << 11 | g << 5 | bl);
}
void eFill(int cx, int cy, int rx, int ry, uint16_t c, int a) {
  if (rx <= 0 || ry <= 0) return;
  for (int dy = -ry; dy <= ry; dy++) {
    int w = (int)(rx * sqrtf(max(0.0f, 1 - (float)dy * dy / ((float)ry * ry))) + 0.5f);
    for (int x = -w; x <= w; x++) fxBlend(cx + x, cy + dy, c, a);
  }
}
void eRing(int cx, int cy, int rx, int ry, int th, uint16_t c, int a) {
  for (int dy = -ry; dy <= ry; dy++) {
    int wo = (int)(rx * sqrtf(max(0.0f, 1 - (float)dy * dy / ((float)ry * ry))) + 0.5f), iy = ry - th, ix = rx - th;
    int wi = abs(dy) < iy ? (int)(ix * sqrtf(max(0.0f, 1 - (float)dy * dy / ((float)iy * iy)))) : -1;
    for (int x = wi + 1; x <= wo; x++) { fxBlend(cx + x, cy + dy, c, a); fxBlend(cx - x, cy + dy, c, a); }
  }
}

// The wall: warm brick lit from the middle, a string of fairy lights; the counter: wood. WHY so warm: a kitchen
// at night in winter, the one bright room.
void kitchen() {
  for (int y = 0; y < G_H; y++) {
    if (y < 336) {
      uint16_t c = mix565(RGB(84, 40, 36), RGB(150, 80, 56), y / 336.0f);
      bool row = y % 28 == 0; int off = (y / 28) & 1 ? 26 : 0;
      for (int x = 0; x < G_W; x++) {
        int dx = x - 233, dy = y - 220; float lit = max(0.0f, 1 - (dx * dx + dy * dy) / 68000.0f) * 0.32f;
        uint16_t cc = mix565(c, RGB(236, 150, 100), lit);
        if (row || (x + off) % 52 == 0) cc = mix565(cc, RGB(56, 26, 22), 0.3f);
        fxBlend(x, y, cc, 255);
      }
    } else {
      uint16_t c = y < 350 ? RGB(226, 172, 106) : mix565(RGB(182, 122, 70), RGB(140, 88, 48), (y - 350) / 116.0f);
      if (y > 350 && y % 19 == 0) c = mix565(c, RGB(110, 66, 36), 0.3f);
      for (int x = 0; x < G_W; x++) fxBlend(x, y, c, 255);
    }
  }
  for (int x = 50; x < 417; x++) { int y = 92 + (x - 233) * (x - 233) / 900; fxBlend(x, y, RGB(40, 30, 30), 255); fxBlend(x, y + 1, RGB(40, 30, 30), 255); }
  static const uint16_t BULB[4] = {RGB(255, 90, 80), RGB(110, 220, 120), RGB(255, 210, 70), RGB(110, 170, 255)};
  for (int k = 0; k < 8; k++) { int x = 72 + k * 46, y = 100 + (x - 233) * (x - 233) / 900; fxDisc(x, y, 14, BULB[k & 3], 110); gBall(x, y, 5, BULB[k & 3]); }
}

static const int BRX = 120, BRY = 30, BDEP = 92;
void vessel(bool pot) {
  int cx = BOWL_X, cy = BOWL_Y;
  if (!pot) {
    eFill(cx, cy + BDEP, 56, 10, RGB(120, 80, 50), 120);
    for (int dy = 0; dy <= BDEP; dy++) {
      int w = (int)(BRX * sqrtf(1 - (float)dy * dy / (BDEP * BDEP)));
      for (int x = -w; x <= w; x++) {
        float sh = max(0.0f, (float)x / BRX);
        uint16_t c = dy >= 24 && dy <= 34 ? mix565(RGB(112, 148, 218), RGB(70, 98, 170), sh) : mix565(RGB(248, 238, 220), RGB(190, 172, 150), sh * 0.7f);
        fxBlend(cx + x, cy + dy, c, 255);
      }
    }
    eFill(cx, cy, BRX, BRY, RGB(222, 206, 182)); eFill(cx, cy + 4, BRX - 10, BRY - 8, RGB(200, 182, 156));
    eRing(cx, cy, BRX + 2, BRY + 2, 4, RGB(254, 250, 240));
    return;
  }
  int top = cy, bot = cy + 88, w = BRX - 6;
  for (int y = top; y <= bot; y++) {
    int ww = y > bot - 16 ? (int)(w * sqrtf(1 - ((y - bot + 16) / 16.0f) * ((y - bot + 16) / 16.0f))) : w;
    for (int x = -ww; x <= ww; x++) { float u = (float)x / w; fxBlend(cx + x, y, mix565(RGB(196, 204, 216), RGB(104, 112, 128), fabsf(u + 0.45f)), 255); }
  }
  gBar(cx - BRX - 22, top + 16, 30, 13, RGB(54, 54, 60)); gBar(cx + BRX - 8, top + 16, 30, 13, RGB(54, 54, 60));
  eFill(cx, cy, w, BRY - 2, RGB(150, 158, 172)); eFill(cx, cy + 3, w - 8, BRY - 8, RGB(66, 70, 80)); eRing(cx, cy, w + 2, BRY, 4, RGB(220, 226, 236));
}
void stove() { eFill(233, BOWL_Y + 104, 150, 22, RGB(44, 40, 44)); eRing(233, BOWL_Y + 104, 120, 16, 3, RGB(90, 86, 90)); }

void contents(bool pot, float m, float ang) {
  if (!ck.blobs) return;
  int cx = BOWL_X, cy = BOWL_Y + 5, rx = pot ? 98 : 104, ry = 19;
  eFill(cx, cy, rx, ry, mix565(ck.blobC[0], ck.r->raw, m));
  for (int k = 1; k < ck.blobs; k++) {
    float a = ang + k * 2.4f, s = 1 - m; if (s < 0.05f) break;
    eFill(cx + (int)(46 * cosf(a) * (0.4f + 0.6f * s)), cy + (int)(7 * sinf(a)), (int)(42 * s) + 4, (int)(11 * s) + 2, mix565(ck.blobC[k], ck.r->raw, m));
  }
  if (ck.stir > 0) for (int j = 0; j < 14; j++) { float r = 8 + j * 6.5f, a = ang * 1.3f + j * 0.55f; fxDisc(cx + (int)(r * cosf(a)), cy + (int)(r * 0.18f * sinf(a)), 4, RGB(255, 250, 240), (int)(150 * (1 - m * 0.6f))); }
  eFill(cx - 46, cy - 6, 22, 4, RGB(255, 255, 255), 70);
}

void item(Item k, uint16_t c, int x, int y, float s) {
  auto S = [&](float v) { return (int)(v * s); };
  const uint16_t W = RGB(250, 250, 246);
  switch (k) {
    case SACK: eFill(x, y + S(6), S(28), S(30), c); gBar(x - S(15), y - S(34), S(30), S(18), c); gBar(x - S(17), y - S(21), S(34), S(6), RGB(150, 100, 60));
      fxDisc(x - S(6), y - S(37), S(7), W, 210); fxDisc(x + S(6), y - S(39), S(6), W, 190);
      eFill(x, y + S(10), S(16), S(15), W, 170); gBar(x - S(1), y - S(2), S(2) + 1, S(24), RGB(200, 150, 50));   // a wheat label
      for (int j = 0; j < 3; j++) { eFill(x - S(5), y + S(j * 6), S(4), S(3), RGB(226, 176, 60)); eFill(x + S(5), y + S(j * 6), S(4), S(3), RGB(226, 176, 60)); } break;
    case JAR: gBar(x - S(24), y - S(24), S(48), S(56), RGB(214, 232, 244), 215); gBar(x - S(20), y - S(8), S(40), S(38), c);
      gBar(x - S(27), y - S(35), S(54), S(13), RGB(214, 70, 70)); for (int j = 0; j < 5; j++) gBar(x - S(24) + S(j * 11), y - S(35), S(3) + 1, S(13), RGB(176, 50, 50));
      gBar(x - S(15), y - S(18), S(5), S(36), W, 150); eFill(x + S(4), y + S(10), S(12), S(9), W, 200); break;   // a ridged lid, a label
    case EGG: eFill(x, y + S(4), S(23), S(30), mix565(c, RGB(120, 80, 50), 0.2f)); eFill(x, y + S(4), S(20), S(27), c); fxDisc(x - S(8), y - S(8), S(8), W, 210);
      for (int j = 0; j < 7; j++) gBall(x - S(12) + S((j * 13) % 26), y + S((j * 17) % 40) - S(12), max(1, S(2)), RGB(196, 150, 110)); break;   // speckles
    case JUG: gBar(x - S(24), y - S(26), S(48), S(60), W); gBar(x - S(24), y + S(2), S(48), S(12), c); eFill(x - S(20), y - S(26), S(10), S(7), W);
      for (int j = 0; j < 8; j++) fxBlend(x - S(28) - j / 2, y - S(30) + j, W, 255), fxBlend(x - S(27) - j / 2, y - S(30) + j, W, 255);   // the spout
      eRing(x + S(26), y + S(4), S(13), S(13), S(4), W); break;   // GOT: fxRing turns gold on a pale picture
    case BLOCK: gBar(x - S(32), y - S(16), S(64), S(34), c); gBar(x, y - S(18), S(34), S(38), W, 235); gBar(x + S(6), y - S(4), S(20), S(5), RGB(80, 130, 200)); break;
  }
}

static void thick(int x0, int y0, int x1, int y1, int r, uint16_t c) {
  int n = max(1, (int)(hypotf(x1 - x0, y1 - y0) / 3));
  for (int k = 0; k <= n; k++) gBall(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, r, c);
}
void spoon(int x, int y) {
  thick(x + 8, y - 8, x + 66, y - 118, 5, RGB(186, 128, 70));
  eFill(x, y, 17, 10, RGB(206, 146, 84)); eFill(x + 1, y, 11, 6, RGB(166, 108, 58));
}
void pin(int x, int y) {
  gBar(x - 7, y - 88, 14, 30, RGB(160, 108, 62)); gBar(x - 7, y + 58, 14, 30, RGB(160, 108, 62));
  gBar(x - 18, y - 62, 36, 124, RGB(220, 172, 112)); gBar(x - 11, y - 56, 6, 112, RGB(244, 212, 168));
}
void dough(float p) {
  int rx = 60 + (int)(105 * p), ry = 46 + (int)(46 * p), cx = 233, cy = 305;
  for (int k = 0; k < 12; k++) { float a = k * 0.5236f + 0.2f; fxDisc(cx + (int)((rx + 16) * cosf(a)), cy + (int)((ry + 9) * sinf(a)), 5, RGB(255, 255, 255), 110); }
  eFill(cx, cy + 7, rx, ry, mix565(ck.r->raw, RGB(110, 70, 40), 0.35f));
  eFill(cx, cy, rx, ry, ck.r->raw);
  eFill(cx - rx / 3, cy - ry / 3, rx / 3, ry / 4, RGB(255, 255, 255), 70);
}

// The bowl (or pot) tipped by ang about its lip at x,y: each pixel turned back into the vessel's own frame.
void tipped(bool pot, int x, int y, float ang, uint16_t c) {
  const float R = 86, D = 66, O = 22;
  float ca = cosf(ang), sa = sinf(ang), ox = x - R * ca, oy = y - R * sa;
  for (int py = (int)oy - 90; py <= (int)oy + 90; py++) for (int px = (int)ox - 90; px <= (int)ox + 90; px++) {
    float dx = px - ox, dy = py - oy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, e = (u / R) * (u / R) + (v / O) * (v / O);
    if (e <= 1) { fxBlend(px, py, e > 0.8f ? RGB(254, 250, 240) : u > -R * 0.35f ? c : pot ? RGB(66, 70, 80) : RGB(200, 182, 156), 255); continue; }
    bool in = pot ? v >= 0 && v <= D && fabsf(u) <= R - 4 : v >= 0 && (u / R) * (u / R) + (v / D) * (v / D) <= 1;
    if (in) fxBlend(px, py, pot ? mix565(RGB(196, 204, 216), RGB(104, 112, 128), fabsf(u / R + 0.45f)) : v > 16 && v < 25 ? RGB(112, 148, 218) : mix565(RGB(248, 238, 220), RGB(190, 172, 150), max(0.0f, u / R) * 0.7f), 255);
  }
}

void flames(int x, int y, float h) {
  uint32_t t = millis();
  for (int k = 0; k < 7; k++) {
    int xk = x - 84 + k * 28; float H = (12 + 34 * h) * (0.8f + 0.2f * sinf(t / 70.0f + k * 1.7f));
    fxDisc(xk, y, 9, RGB(90, 140, 255), 230); fxDisc(xk, y - (int)(H * 0.45f), 7 + (int)(4 * h), RGB(255, 150, 40), 220); fxDisc(xk, y - (int)(H * 0.8f), 4 + (int)(3 * h), RGB(255, 232, 90), 210);
  }
}

// Nutmeg the elf, peeking over the counter: pointed ears that twitch, eyes that blink, a grin when it goes well.
void elfPeek(int x, int y, bool happy, uint32_t ms) {
  int flick = (int)(2 * sinf(ms / 300.0f));
  const uint16_t SKIN = RGB(246, 207, 168), SHADE = RGB(224, 169, 132), HAIR = RGB(163, 86, 42), HAT = RGB(47, 154, 94);
  for (int s : {-1, 1}) {                        // the ears, narrowing to a point
    eFill(x + s * 29, y - 1, 10, 9, SKIN); eFill(x + s * 37, y - 6 - flick, 7, 6, SKIN); eFill(x + s * 43, y - 11 - flick, 4, 4, SKIN);
    eFill(x + s * 31, y - 2, 6, 4, SHADE); }
  eFill(x, y - 17, 29, 14, HAIR); eFill(x, y + 1, 28, 27, SKIN);
  eFill(x, y - 24, 27, 8, HAIR); gBar(x - 28, y - 31, 56, 8, RGB(217, 68, 54)); eFill(x, y - 36, 24, 11, HAT);
  elfEyes(x, y, 0, 0, ms);                       // v1.26: they follow the food (elfLook)
  eFill(x, y + 4, 4, 3, SHADE);
  fxDisc(x - 19, y + 9, 7, RGB(255, 127, 140), happy ? 170 : 110); fxDisc(x + 19, y + 9, 7, RGB(255, 127, 140), happy ? 170 : 110);
  if (happy) { eFill(x, y + 15, 9, 6, RGB(122, 36, 54)); eFill(x, y + 18, 5, 2, RGB(240, 138, 154)); }
  else { eFill(x, y + 14, 7, 3, RGB(122, 36, 54)); eFill(x, y + 12, 8, 3, SKIN); }
}

void oven() {
  gBar(96, 118, 274, 330, RGB(236, 224, 204)); gBar(96, 118, 274, 60, RGB(200, 84, 64));
  gBall(233, 148, 21, RGB(250, 248, 240)); fxRing(233, 148, 21, RGB(120, 60, 50), 255);
  gBall(150, 148, 12, RGB(236, 224, 204)); gBall(316, 148, 12, RGB(236, 224, 204));
  gBar(116, 190, 234, 230, RGB(222, 208, 186)); gBar(150, 198, 166, 10, RGB(150, 150, 162));
  gBar(140, 222, 186, 152, RGB(46, 32, 28)); gBar(146, 336, 174, 4, RGB(96, 84, 80));
}
void ovenLive(float t, float glow) {
  float a = -1.5708f + t * 6.283f;
  for (int k = 0; k < 16; k++) fxBlend(233 + (int)(k * cosf(a)), 148 + (int)(k * sinf(a)), RGB(220, 40, 40), 255);
  for (int k = 0; k < 16; k++) fxBlend(234 + (int)(k * cosf(a)), 148 + (int)(k * sinf(a)), RGB(220, 40, 40), 255);
  if (glow > 0) gBar(140, 222, 186, 152, RGB(255, 140, 50), (int)(glow * 110));
}
void ghost(int x, int y, float press) {
  fxDisc(x, y, 20, RGB(255, 255, 255), 150); fxRing(x, y, 22 + (int)(10 * press), RGB(255, 255, 255), 220 - (int)(150 * press));
}
void meter(float p) {
  for (int k = 0; k < 5; k++) {
    int x = 153 + k * 40, y = 432; bool on = p >= (k + 1) / 5.0f - 0.001f;
    if (on) for (int w = -1; w <= 1; w++) { fxStar(x + w, y, 11, RGB(255, 212, 0), 255); fxStar(x, y + w, 11, RGB(255, 212, 0), 255); }
    else fxStar(x, y, 8, RGB(120, 80, 60), 200);
  }
}
