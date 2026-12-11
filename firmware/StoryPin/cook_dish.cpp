// REF: CONTRACTS §2ab — the food: cut pieces, what is poured, the served dish and its toppings (see cook_kit.h).
#include "cook_kit.h"
#include "games.h"
#include "tapfx.h"
#include <algorithm>

static void star5(int x, int y, int r, uint16_t c, int a) {
  float px[10], py[10];
  for (int k = 0; k < 10; k++) { float an = -1.5708f + k * 0.6283f, q = k & 1 ? r * 0.48f : r; px[k] = x + q * cosf(an); py[k] = y + q * sinf(an); }
  for (int yy = y - r; yy <= y + r; yy++) {
    float xs[10]; int n = 0;
    for (int k = 0; k < 10; k++) { int j = (k + 1) % 10; if ((py[k] <= yy) != (py[j] <= yy)) xs[n++] = px[k] + (yy - py[k]) * (px[j] - px[k]) / (py[j] - py[k]); }
    std::sort(xs, xs + n);
    for (int i = 0; i + 1 < n; i += 2) for (int xx = (int)xs[i]; xx <= (int)xs[i + 1]; xx++) fxBlend(xx, yy, c, a);
  }
}
void piece(Shape s, int x, int y, int r, uint16_t c, int a) {
  auto Q = [&](float v) { return (int)(v * r); };
  if (s == STAR) { star5(x, y, r, c, a); return; }
  if (s == MAN) {
    eFill(x, y - Q(.6f), Q(.34f), Q(.34f), c, a); eFill(x, y + Q(.12f), Q(.38f), Q(.46f), c, a);
    gBar(x - Q(.86f), y - Q(.24f), Q(1.72f), Q(.3f) + 1, c, a);
    eFill(x - Q(.26f), y + Q(.62f), Q(.19f), Q(.36f), c, a); eFill(x + Q(.26f), y + Q(.62f), Q(.19f), Q(.36f), c, a);
    return;
  }
  for (int k = 0; k < 8; k++) { int w = Q(.86f - .1f * k); gBar(x - w / 2, y - Q(.3f) + Q(.14f * k), w, Q(.14f) + 1, c, a); }   // a carrot, for the reindeer
  eFill(x, y - Q(.34f), Q(.43f), Q(.12f), c, a);
  for (int i : {-1, 0, 1}) eFill(x + i * Q(.26f), y - Q(.66f) + abs(i) * Q(.1f), Q(.1f), Q(.26f), c, a);
}
static uint16_t food() { return ck.baked ? ck.r->baked : mix565(ck.r->raw, ck.r->baked, ck.bake); }
static const uint16_t CASE[3] = {RGB(255, 170, 190), RGB(150, 210, 255), RGB(190, 240, 170)};

void target(Dish d, int k) {
  if (d == STACK) {
    eFill(233, 386, 104, 14, RGB(255, 90, 40), 90);
    gBar(340, 330, 110, 16, RGB(40, 40, 46)); eFill(233, 344, 124, 46, RGB(36, 36, 42)); eFill(233, 340, 110, 38, RGB(66, 66, 74)); eRing(233, 340, 124, 46, 4, RGB(116, 116, 126));
  } else if (d == MUG) {
    eRing(316, 316, 34, 34, 10, RGB(200, 64, 74));   // GOT: fxRing turns gold on a pale picture
    gBar(160, 252, 146, 136, RGB(210, 70, 80)); gBar(170, 262, 14, 110, RGB(236, 120, 126));
    eFill(233, 254, 73, 18, RGB(232, 100, 110)); eFill(233, 256, 64, 13, RGB(70, 30, 34));
  } else if (d == CUPS) {
    int x = CUP[k][0], y0 = CUP[k][1] - 26;
    for (int y = 0; y <= 54; y++) { int w = 36 - y / 4; for (int i = -w; i <= w; i++) fxBlend(x + i, y0 + y, (i + 40) % 9 < 2 ? mix565(CASE[k], RGB(255, 255, 255), 0.4f) : CASE[k], 255); }
    eFill(x, y0, 36, 9, mix565(CASE[k], RGB(80, 60, 60), 0.4f));
  }
}
void filled(Dish d, int k, float f) {
  if (f <= 0) return;
  if (d == STACK) { float s = sqrtf(f); eFill(233, 340, (int)(96 * s), (int)(32 * s), ck.r->raw); eFill(233 - (int)(30 * s), 332, (int)(20 * s), (int)(5 * s), RGB(255, 255, 255), 80); }
  else if (d == MUG) eFill(233, 256, 64, 13, mix565(RGB(70, 30, 34), ck.r->raw, f));
  else if (d == CUPS) { int x = CUP[k][0], y0 = CUP[k][1] - 26; eFill(x, y0 - (int)(6 * f), 34, 4 + (int)(10 * f), food()); }
}
void pancake(int x, int y, float sq, float done) {
  uint16_t c = mix565(ck.r->raw, ck.r->baked, done);
  eFill(x, y + 4, 90, (int)(28 * sq) + 2, mix565(c, RGB(110, 60, 20), 0.35f)); eFill(x, y, 88, (int)(26 * sq) + 1, c);
  if (done < 0.5f && sq > 0.5f) for (int k = 0; k < 7; k++) fxRing(x - 60 + k * 20, y - 8 + (k * 7) % 16, 3, RGB(255, 250, 230), (int)(200 * (1 - 2 * done)));
}

// Where a topping tapped at x,y lands: on the nearest piece or case, else inside the food.
static void clampE(int cx, int cy, int rx, int ry, int x, int y, int16_t &ox, int16_t &oy) {
  float dx = (x - cx) / (float)rx, dy = (y - cy) / (float)ry, d = sqrtf(dx * dx + dy * dy);
  if (d > 1) { dx /= d; dy /= d; }
  ox = cx + (int)(dx * rx); oy = cy + (int)(dy * ry);
}
static int nearest(const int16_t (*p)[2], int x, int y, uint8_t skip) {
  int best = -1; long bd = 1L << 30;
  for (int k = 0; k < 3; k++) { if (skip >> k & 1) continue; long d = (long)(x - p[k][0]) * (x - p[k][0]) + (long)(y - p[k][1]) * (y - p[k][1]); if (d < bd) { bd = d; best = k; } }
  return best;
}
// v1.26: cupcakes frost all three, then put a cherry on each, in one step (six taps).
Top topNow() {
  Top t = ck.r->top[ck.si]; if (t != FROST) return t;
  int n = 0; for (int i = 0; i < ck.nd; i++) n += ck.drop[i].top == FROST;
  return n >= 3 ? CHERRY : FROST;
}
void foodSpot(int x, int y, int16_t &ox, int16_t &oy, uint8_t &k) {
  Top t = topNow();
  if (t == FROST || t == CHERRY) {
    uint8_t have = 0; for (int i = 0; i < ck.nd; i++) if (ck.drop[i].top == t) have |= 1 << ck.drop[i].k;
    int j = nearest(CUP, x, y, have); if (j < 0) j = 0;
    ox = CUP[j][0]; oy = CUP[j][1] - 34; k = j; return;
  }
  k = ck.nd;
  switch (ck.r->dish) {
    case TRAY: { int j = nearest(PIECE, x, y, 0); clampE(PIECE[j][0], PIECE[j][1], 16, 16, x, y, ox, oy); break; }
    case STACK: clampE(233, 286, 86, 22, x, y, ox, oy); break;
    case MUG: clampE(233, 256, 46, 8, x, y, ox, oy); break;
    default: clampE(233, 300, 120, 74, x, y, ox, oy); break;
  }
}
void dropDraw(const Drop &d, int dy) {
  int x = d.x, y = d.y - dy;
  switch (d.top) {
    case SPRINKLE: for (int j = 0; j < 5; j++) { float a = j * 1.26f + d.k; int sx = x + (int)(11 * cosf(a)), sy = y + (int)(8 * sinf(a));
        if ((j + d.k) & 1) gBar(sx - 5, sy - 2, 10, 4, gRainbow(j + d.k)); else gBar(sx - 2, sy - 5, 4, 10, gRainbow(j + d.k)); } break;
    case BERRY: gBall(x, y, 10, RGB(70, 80, 200)); gBall(x - 3, y - 3, 3, RGB(200, 210, 255)); break;
    case MALLOW: gBar(x - 11, y - 9, 22, 18, RGB(236, 230, 236)); gBar(x - 11, y - 11, 22, 15, RGB(255, 252, 252)); break;
    case PIZZATOP: if (d.k % 3 == 0) { gBar(x - 13, y - 5, 26, 9, RGB(255, 222, 90)); gBar(x - 8, y + 2, 18, 7, RGB(255, 236, 140)); }
      else for (int t = 0; t < 4; t++) fxRing(x, y, (d.k % 3 == 1 ? 10 : 7) - t, d.k % 3 == 1 ? RGB(60, 170, 60) : RGB(40, 34, 40), 255); break;
    case BUTTON: gBall(x, y, 7, d.k & 1 ? RGB(240, 60, 60) : RGB(255, 255, 255)); gBall(x, y, 3, d.k & 1 ? RGB(255, 140, 140) : RGB(110, 200, 255)); break;
    case FROST: { uint16_t c = mix565(CASE[d.k], RGB(255, 255, 255), 0.45f); eFill(x, y + 8, 36, 12, c); eFill(x, y - 4, 27, 11, c); eFill(x, y - 14, 17, 9, c); eFill(x - 8, y - 8, 8, 4, RGB(255, 255, 255), 150); break; }
    case CHERRY: gBall(x, y - 26, 9, RGB(220, 30, 50)); gBall(x - 3, y - 29, 3, RGB(255, 170, 170)); for (int t = 0; t < 12; t++) fxBlend(x + t / 2, y - 35 - t, RGB(80, 140, 60), 255); break;
  }
}

template <class FX, class FY, class FS> static void traceAt(int i, FX X, FY Y, FS S) {   // a ball on the point, a line to the one before
  if (ck.tx[i] < 0) return;
  uint16_t tc = ck.r->trace;
  gBall(X(ck.tx[i]), Y(ck.ty[i]), S(10), tc);
  if (!i || ck.tx[i - 1] < 0) return;
  int n = max(1, (int)(hypotf(ck.tx[i] - ck.tx[i - 1], ck.ty[i] - ck.ty[i - 1]) / 3));
  for (int j = 1; j < n; j++) gBall(X(ck.tx[i - 1] + (ck.tx[i] - ck.tx[i - 1]) * j / n), Y(ck.ty[i - 1] + (ck.ty[i] - ck.ty[i - 1]) * j / n), S(9), tc);
}
void traceDraw(int i) { traceAt(i, [](int x) { return x; }, [](int y) { return y; }, [](int r) { return r; }); }

// The dish as it is now. sc < 1: shrunk into the oven's window around ox,oy, the toppings as dots.
void served(float sc, int ox, int oy) {
  auto X = [&](int x) { return ox + (int)((x - 233) * sc); }; auto Y = [&](int y) { return oy + (int)((y - 300) * sc); }; auto S = [&](int r) { return max(1, (int)(r * sc)); };
  uint16_t c = food(), edge = mix565(c, RGB(90, 50, 20), 0.35f);
  switch (ck.r->dish) {
    case TRAY: gBar(X(66), Y(246), S(334), S(116), RGB(86, 86, 96)); gBar(X(74), Y(252), S(318), S(104), RGB(124, 124, 136));
      for (int k = 0; k < 3; k++) { piece(ck.r->shape, X(PIECE[k][0]), Y(PIECE[k][1]) + S(3), S(40), edge); piece(ck.r->shape, X(PIECE[k][0]), Y(PIECE[k][1]), S(37), c); } break;
    case STACK: eFill(X(233), Y(336), S(150), S(44), RGB(246, 246, 250)); eRing(X(233), Y(336), S(150), S(44), S(6), RGB(214, 218, 230));
      for (int k = 0; k < 3; k++) { eFill(X(233), Y(326 - k * 16), S(112), S(34), edge); eFill(X(233), Y(322 - k * 16), S(110), S(31), c); } break;
    case MUG: target(MUG, 0); filled(MUG, 0, 1); break;
    case PIZZA: eFill(X(233), Y(300), S(156), S(100), edge); eFill(X(233), Y(298), S(152), S(96), mix565(c, RGB(255, 230, 170), 0.2f)); eFill(X(233), Y(300), S(136), S(84), c); break;
    case CUPS: for (int k = 0; k < 3; k++) { if (sc >= 1) target(CUPS, k);
        else gBar(X(CUP[k][0] - 34), Y(CUP[k][1] - 26), S(68), S(54), CASE[k]);
        eFill(X(CUP[k][0]), Y(CUP[k][1] - 30) - S((int)(10 * ck.bake + (ck.baked ? 10 : 0))), S(34), S(10 + (int)(14 * ck.bake)), c); } break;
  }
  for (int i = 0; i < ck.nt; i++) traceAt(i, X, Y, S);
  for (int i = 0; i < ck.nd; i++) { if (sc >= 1) dropDraw(ck.drop[i], 0); else gBall(X(ck.drop[i].x), Y(ck.drop[i].y), S(9), ck.drop[i].top == PIZZATOP ? RGB(255, 222, 90) : RGB(255, 255, 255)); }
}
