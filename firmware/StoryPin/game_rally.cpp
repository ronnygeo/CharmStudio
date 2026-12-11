// REF: CONTRACTS §2aa — Spark Rally: keep a spark going between your cushion and the elf's. The elf's never misses; when
// yours does, the elf just serves again. The round wall of the screen bounces it. Score: every return you make.
// WHY the top one is a cushion, not the elf: a ball that hits a paddle would be a ball that hits the elf.
#include "games.h"
#include "tapfx.h"

static const int PY = 336, PH = 74, QY = 142, QH = 46, R = 13;   // your cushion's row and half-width, the elf's, the spark
static float bx, by, vx, vy, pad, elf, speed;
static int hits, extra, run, hitX;               // run: returns in a row, since you last let one by
static uint32_t serveAt, popAt, hitAt; static bool held;
// Look 2: three bubbles in the middle the spark pops (+1); look 3: one gold star it passes through (+3).
struct Bonus { float x, y; uint32_t back; uint8_t on; };
static Bonus bo[3]; static int nb, popX, popY;
static void place(Bonus &b) { b.x = 150 + gRand() * 166; b.y = 210 + gRand() * 60; b.on = 1; }
static float tx[5], ty[5];

// WHY aimed at you (2026-11-26): on a 1.75" round screen, wall bounces made it too hard to follow for a six-year-old.
static void aim() {                               // the elf's serves and returns go to your cushion, give or take a little
  float spread = 50 + min(60, run * 6);           // WHY: a long rally asks for a little more steering, never a miss
  float t = (PY - by) / max(fabsf(vy), 1.0f), want = (pad + (gRand() - 0.5f) * spread - bx) / max(t, 0.2f);
  vx = constrain(want, -0.55f * speed, 0.55f * speed); vy = sqrtf(max(speed * speed - vx * vx, 1.0f));
}
static void serve(uint32_t ms) { bx = elf; by = QY + 18; vy = speed; aim(); serveAt = ms + 600; }   // WHY 600: 900 felt slow; the elf's cushion glows meanwhile
static void begin() { nb = gLook() == 2 ? 3 : gLook() == 3 ? 1 : 0; for (int k = 0; k < nb; k++) place(bo[k]); popAt = hitAt = 0; extra = run = 0; held = false; pad = elf = 233; hits = 0; speed = 125; serve(0); serveAt = 0; for (int k = 0; k < 5; k++) { tx[k] = bx; ty[k] = by; } }
static void clampPad(float &x, int row, int half) { int x0, x1; gSpan(row, 6, x0, x1); x = constrain(x, (float)(x0 + half), (float)(x1 - half)); }

static void step(const GameIn &in) {
  bool lost = false;
  if (in.down && in.y > 900) pad = bx; else pad = gSlide(in, pad, &lost);   // tests ("Qfinger 0,999"): a cushion that never misses
  if (gHelp && vy > 0 && by > 190) pad = lost ? gAssist(pad, bx, in.dt) : pad + (bx - pad) * min(1.0f, in.dt * 0.8f);   // §2aa v1.21: a lighter pull
  clampPad(pad, PY, PH);
  float want = vy < 0 ? bx : 233 + (bx - 233) * 0.3f;          // the elf's goes to meet it, then drifts back to the middle
  elf += constrain(want - elf, -420 * in.dt, 420 * in.dt);
  clampPad(elf, QY, QH);
  held = in.ms < serveAt;
  if (held) { bx = elf; by = QY + 18; return; }                 // held, about to be served
  for (int k = 4; k > 0; k--) { tx[k] = tx[k - 1]; ty[k] = ty[k - 1]; } tx[0] = bx; ty[0] = by;
  bx += vx * in.dt; by += vy * in.dt;
  float dx = bx - 233, dy = by - 233, d = sqrtf(dx * dx + dy * dy), lim = 233 - R - 3;
  if (d > lim && dx * vx + dy * vy > 0) {                     // the round wall: straight back off it
    float nx = dx / d, ny = dy / d, dot = vx * nx + vy * ny;
    vx -= 2 * dot * nx; vy -= 2 * dot * ny; bx = 233 + nx * lim; by = 233 + ny * lim;
    gBlip(880, 30);
  }
  if (vy < 0 && by - R <= QY + 7) { by = QY + 7 + R; vy = fabsf(vy); aim(); gBlip(659, 70); }   // the elf's return, always, to you
  if (vy > 0 && by + R >= PY - 7 && by + R <= PY + 26 && fabsf(bx - pad) <= PH + R + 16) {   // yours: a generous edge
    by = PY - 7 - R; speed = min(215.0f, speed * 1.03f);
    vx += (bx - pad) * 2.0f; float n = sqrtf(vx * vx + vy * vy); vx = vx / n * speed; vy = -fabsf(vy / n * speed);
    if (fabsf(vy) < speed * 0.5f) { vy = -speed * 0.5f; vx = (vx < 0 ? -1 : 1) * speed * 0.866f; }   // never too flat to come back
    hits++; run++; hitAt = millis(); hitX = (int)bx; gBlip(gPenta(run % 8), 80);   // a rally climbs the scale
  }
  for (int k = 0; k < nb; k++) {
    Bonus &b = bo[k];
    if (!b.on) { if (in.ms >= b.back) place(b); continue; }
    if (hypotf(bx - b.x, by - b.y) > R + 22) continue;
    b.on = 0; b.back = in.ms + 2200; extra += nb == 1 ? 3 : 1; popAt = millis(); popX = (int)b.x; popY = (int)b.y; gBlip(nb == 1 ? 1319 : 1175, 90);
  }
  if (by - R > PY + 56) { speed = max(125.0f, speed * 0.85f); run = 0; gBlip(440, 70); serve(in.ms); }   // past you: no harm done, a little slower, the elf serves again
}

static void draw() {
  uint32_t now = millis(), age = now - hitAt;
  if (held) fxDisc((int)elf, QY, QH, 0x2CCB, 70 + (int)(50 * sinf(now / 120.0f)));
  gBar((int)elf - QH, QY - 7, 2 * QH, 14, 0x2CCB); gBar((int)elf - QH + 6, QY - 5, 2 * QH - 12, 4, 0xBF99, 170); fxStar((int)elf, QY, 6, 0xFFF4, 255);   // v1.21: the elf's, lilac
  int dip = age < 160 ? 4 - (int)(age / 40) : 0;                     // yours gives a little under the spark
  gBar((int)pad - PH, PY - 7 + dip, 2 * PH, 14, 0xFEA0); gBar((int)pad - PH + 6, PY - 5 + dip, 2 * PH - 12, 4, 0xFFF4, 160);
  gPop(hitX, PY - 14, 0, age, run && run % 5 == 0 ? 0xFEA0 : 0xFFF4);
  if (run >= 5 && run % 5 == 0 && age < 700) for (int k = 0; k < 8; k++) { float a = k * 0.785f + age / 200.0f; fxStar((int)pad + (int)(PH * cosf(a)), PY + (int)(26 * sinf(a)), 8, 0xFEA0, 255 - (int)(age / 3)); }   // five in a row: stars round yours
  for (int k = 0; k < nb; k++) if (bo[k].on) {
    int x = (int)bo[k].x, y = (int)bo[k].y + (int)(4 * sinf(millis() / 300.0f + k * 2));
    if (nb == 1) { fxDisc(x, y, 38, 0xFEA0, 130); for (int w = -2; w <= 2; w++) { fxStar(x + w, y, 22, 0xFEA0, 255); fxStar(x, y + w, 22, 0xFEA0, 255); } gBall(x, y, 7, 0xFFF4); }
    else { fxDisc(x, y, 21, 0xAEFF, 95); for (int w = 0; w < 3; w++) fxRing(x, y, 21 - w, w == 1 ? 0xFFFF : 0xAEFF, 240); gBall(x - 7, y - 8, 4, 0xFFFF); }
  }
  if (popAt && millis() - popAt < 300) { int r = 18 + (int)(millis() - popAt) / 8; for (int k = 0; k < 8; k++) fxDisc(popX + (int)(r * cosf(k * 0.785f)), popY + (int)(r * sinf(k * 0.785f)), 3, 0xFFFF, 220); }
  uint16_t c = gLook() == 1 ? gRainbow(hits) : 0xFFF4;              // look 1: a new colour each time you hit it
  for (int k = 4; k >= 0; k--) fxDisc((int)tx[k], (int)ty[k], 9 - k, gLook() == 1 ? gRainbow(hits + k + 1) : 0xFFF4, (gLook() == 1 ? 170 : 90) - k * 16);
  fxDisc((int)bx, (int)by, 24, c, 150); gBall((int)bx, (int)by, R, c);
}
static int score() { return hits + extra; }
extern const GameDef GAME_RALLY;
const GameDef GAME_RALLY = {"rally", 35, 0x08A7, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
