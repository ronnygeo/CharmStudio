// REF: CONTRACTS §2aa — Lantern Wall: bounce the spark off your cushion to light the lanterns. A lit one stays lit
// and lets the spark through. All lit: a bonus, and a new evening's lanterns. Score: lanterns lit.
// WHY lighting, not breaking: nothing on this charm breaks.
#include "games.h"
#include "tapfx.h"

static const int PY = 352, PH = 62, R = 11, NL = 21, LR = 16;   // WHY 62, 11: at 50 and 9 it was much harder than rally
static int16_t lx[NL], ly[NL]; static uint8_t lit[NL], gold[NL];   // look 3: three gold lanterns, worth 3
static float bx, by, vx, vy, pad, speed;
static int points, left, drops, popN, popX, popY;   // drops: let by in a row
static uint32_t serveAt, doneAt, popAt;
static float tx[4], ty[4];                          // the spark's last places: a short comet tail

static void lantern(int k) {                       // k < 0: all of them
  for (int i = k < 0 ? 0 : k; i < (k < 0 ? NL : k + 1); i++) {
    int x = lx[i], y = ly[i];
    gBar(x - 1, y - LR - 6, 2, 7, 0x8410);                   // its string
    uint16_t c = gLook() == 1 ? gRainbow(i) : 0xFEA0;               // look 1: each lights its own colour
    if (lit[i]) { fxDisc(x, y, LR + 14, c, 170); gBall(x, y, LR, c); gBall(x, y, LR - 5, 0xFFF4); }
    else if (gold[i]) { fxDisc(x, y, LR + 8, 0xFEA0, 90); gBall(x, y, LR, 0xFEA0); gBall(x, y, LR - 4, 0xC380); fxStar(x, y, 7, 0xFFF4, 255); }
    else { gBall(x, y, LR, 0x6B6D); gBall(x, y, LR - 3, 0x4A8A); gBall(x - 4, y - 5, 3, 0x9CF3); }
  }
}
static void hang() {                               // look 2: hung in an arch, the ends lower
  int k = 0;
  for (int r = 0; r < 3; r++) for (int i = 0; i < 7; i++, k++) { lx[k] = 233 + (i - 3) * 46; ly[k] = (gLook() == 2 ? 232 + (i - 3) * (i - 3) * 5 : 250) - r * 40; lit[k] = gold[k] = 0; }
  if (gLook() == 3) for (int n = 0; n < 3; ) { int g = (int)(gRand() * (NL - 0.01f)); if (!gold[g]) { gold[g] = 1; n++; } }
  left = NL; gStill(lantern, -1, true);
}
static void serve(uint32_t ms) { bx = pad; by = PY - 22; float a = (gRand() - 0.5f) * 1.2f; vx = sinf(a) * speed; vy = -cosf(a) * speed; serveAt = ms + 600; }
static void begin() { pad = 233; points = drops = popN = 0; popAt = 0; speed = 150; doneAt = 0; hang(); serve(0); serveAt = 0; for (int k = 0; k < 4; k++) { tx[k] = bx; ty[k] = by; } }
static void step(const GameIn &in) {
  bool lost = false;
  if (in.down && in.y > 900) pad = bx; else pad = gSlide(in, pad, &lost);   // tests: a cushion that never misses
  if (lost && vy > 0) pad = gAssist(pad, bx, in.dt);   // REF: §2aa v1.21 — finger lost: a slow drift under the spark
  int x0, x1; gSpan(PY, 6, x0, x1); pad = constrain(pad, (float)(x0 + PH), (float)(x1 - PH));
  if (doneAt && in.ms - doneAt > 900) { doneAt = 0; hang(); speed = min(300.0f, speed * 1.08f); }   // a new evening
  if (in.ms < serveAt) { bx = pad; by = PY - 22; for (int k = 0; k < 4; k++) { tx[k] = bx; ty[k] = by; } return; }
  for (int k = 3; k > 0; k--) { tx[k] = tx[k - 1]; ty[k] = ty[k - 1]; } tx[0] = bx; ty[0] = by;
  if (left && left <= 3 && vy < 0) {                 // WHY: the last few drag on; going up, the spark leans toward one
    int to = -1; float best = 1e9f;
    for (int k = 0; k < NL; k++) if (!lit[k]) { float d = hypotf(lx[k] - bx, ly[k] - by); if (d < best) { best = d; to = k; } }
    if (to >= 0) { float want = atan2f(ly[to] - by, lx[to] - bx), now = atan2f(vy, vx), d = want - now;
      if (d > 3.1416f) d -= 6.2832f; else if (d < -3.1416f) d += 6.2832f;
      now += constrain(d, -0.9f * in.dt, 0.9f * in.dt); vx = cosf(now) * speed; vy = sinf(now) * speed; }
  }
  bx += vx * in.dt; by += vy * in.dt;
  float dx = bx - 233, dy = by - 233, d = sqrtf(dx * dx + dy * dy), lim = 233 - R - 3;
  if (d > lim && dx * vx + dy * vy > 0) { float nx = dx / d, ny = dy / d, dot = vx * nx + vy * ny; vx -= 2 * dot * nx; vy -= 2 * dot * ny; bx = 233 + nx * lim; by = 233 + ny * lim; gBlip(880, 30); }
  if (by - R < 112 && vy < 0) vy = -vy;                       // under the score
  for (int k = 0; k < NL; k++) {
    if (lit[k]) continue;
    float ex = bx - lx[k], ey = by - ly[k];
    if (ex * ex + ey * ey > (LR + R) * (LR + R)) continue;
    lit[k] = 1; points += gold[k] ? 3 : 1; left--; gStill(lantern, k, false); popN = gold[k] ? 3 : 1; popX = lx[k]; popY = ly[k]; popAt = millis();
    if (fabsf(ex) > fabsf(ey)) vx = ex > 0 ? fabsf(vx) : -fabsf(vx); else vy = ey > 0 ? fabsf(vy) : -fabsf(vy);
    gBlip(gPenta((NL - left) * 9 / NL), 70);                   // the wall fills, the notes climb
    if (!left) { points += 5; doneAt = in.ms | 1; gBlip(1047, 260); popN = 5; popX = 233; popY = 230; }
    break;
  }
  if (vy > 0 && by + R >= PY - 7 && by + R <= PY + 18 && fabsf(bx - pad) <= PH + R + 12) {   // a generous edge, as in rally
    by = PY - 7 - R; vx += (bx - pad) * 3.0f; float n = sqrtf(vx * vx + vy * vy); vx = vx / n * speed; vy = -fabsf(vy / n * speed);
    gBlip(523, 60); drops = 0;
  }
  if (fabsf(vy) < speed * 0.45f) { vy = (vy < 0 ? -1 : 1) * speed * 0.45f; vx = (vx < 0 ? -1 : 1) * speed * 0.893f; }   // never too flat
  if (by - R > PY + 56) { gBlip(440, 70); if (++drops >= 2) speed = max(130.0f, speed * 0.88f); serve(in.ms); }   // past you: no harm done, it comes back; two running, slower
}
static void draw() {
  gBar((int)pad - PH, PY - 7, 2 * PH, 14, 0xFEA0); gBar((int)pad - PH + 6, PY - 5, 2 * PH - 12, 4, 0xFFF4, 160);
  for (int k = 3; k >= 0; k--) fxDisc((int)tx[k], (int)ty[k], 8 - k, 0xFFF4, 90 - k * 18);
  fxDisc((int)bx, (int)by, 22, 0xFFF4, 150); gBall((int)bx, (int)by, R, 0xFFF4);
  gPop(popX, popY, popN, millis() - popAt, popN > 1 ? 0xFEA0 : 0xFFF4);
}
static int score() { return points; }
extern const GameDef GAME_WALL;
const GameDef GAME_WALL = {"wall", 35, 0x0886, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
