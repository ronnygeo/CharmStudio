// REF: CONTRACTS §2aa (v1.24) — Star Globe: the round screen is a snow globe. A shake (or a
// rub, or three taps on the snow) whirls the fog away and three or four charms swirl round the glass; tap them before
// the snow settles. Silver star 1, gold bell 3, rainbow comet 5; all of a swirl, 3 more. Nothing is lost by waiting.
#include "games.h"
#include "magic.h"
#include "tapfx.h"

static const int CX = 233, CY = 258, GR = 196;     // the glass
struct Charm { float a, r, va; uint8_t kind, on; };
struct Flake { float x, y, vx, vy; };
struct Pop { int x, y, n; uint32_t at; };
static Charm cm[4]; static Flake fl[24]; static Pop pops[2];
static float fog, fogShown, settle, rubLen, tb; static int points, wave, got, taps, arp; static int16_t lx, ly, ripX, ripY;
static uint32_t rubAt, quietAt, shakes, arpAt, ripAt;
static const uint16_t KC[4][3] = {{0xFFFF, 0xFEA0, 0xF81F}, {0xAF5F, 0xFFF4, 0xF81F}, {0xFDB8, 0xF8B2, 0xF81F}, {0xFFE0, 0xFD20, 0xF81F}};   // by look

static void glass(int) {
  for (int w = 0; w < 3; w++) fxRing(CX, CY, GR + w, 0xFFFF, 70 - w * 20);
  fxDisc(CX - 92, CY - 118, 16, 0xFFFF, 70); fxDisc(CX - 70, CY - 140, 7, 0xFFFF, 60);   // a glint on the glass (a ring read as a target)
  gBar(CX - 120, CY + GR - 26, 240, 34, 0x8B26);    // the stand
}
// GOT (2026-11-30, on the charm): fog drawn every frame dirtied the whole globe: 15 fps, nearly every frame slow.
// Now it is painted into the backdrop a step at a time as it returns, and drawn live only while a swirl melts it.
static const int FOGX[6] = {128, 233, 338, 160, 306, 233}, FOGY[6] = {200, 170, 200, 300, 300, 380};
static int fogBaked; static float fogMelt;
static void fogPaint(int) { for (int k = 0; k < 6; k++) fxDisc(FOGX[k], FOGY[k], 62, 0xDEFB, 34); }
static void pop(int x, int y, int n) { Pop &p = pops[0].at <= pops[1].at ? pops[0] : pops[1]; p = {x, y, n, millis()}; }   // two at once: neither cut short
static void swirl() {
  bool missed = wave && got < wave;               // a swirl left untapped: the next one stays longer
  if (fogBaked) { gStill(glass, 0, true); fogBaked = 0; fogMelt = 1; }   // a fresh, clear globe; the fog melts off it live
  fog = 0; got = 0;
  int n = 3 + (gRand() < 0.4f), k = 0;
  for (auto &c : cm) { c.on = 0; if (k < n) { float q = gRand(); c = {k * 6.283f / n + gRand(), 95 + gRand() * 50, 1.6f, (uint8_t)(q < 0.08f * gLuck() ? 2 : q < 0.3f * gLuck() ? 1 : 0), 1}; k++; } }
  wave = n; settle = missed ? 8.5f : 6.5f;
  for (auto &f : fl) { float dx = f.x - CX, dy = f.y - CY, d = max(20.0f, sqrtf(dx * dx + dy * dy)); f.vx = -dy / d * 220; f.vy = dx / d * 220; }
  arp = 4; arpAt = 0;                              // WHY timed: blips share one voice; four at once played only the last
  Serial.printf("StoryPin: [globe] swirl charms=%d\n", n);
}
static void begin() {
  memset(cm, 0, sizeof cm); memset(pops, 0, sizeof pops); points = wave = got = taps = arp = 0; rubAt = ripAt = 0;
  fog = fogShown = 1; fogBaked = 0; fogMelt = 0; settle = 0; rubLen = 0; tb = 9; lx = ly = -1;
  quietAt = millis(); shakes = magicShakes();
  for (auto &f : fl) { float a = gRand() * 6.283f, r = gRand() * (GR - 20); f = {CX + r * cosf(a), CY + r * sinf(a), 0, 20}; }
  gStill(glass, 0, false);
  for (int k = 0; k < 4; k++) gStill(fogPaint, k, false);
  fogBaked = 4;
}
static void step(const GameIn &in) {
  uint32_t now = millis();
  if (arp && now >= arpAt) { gBlip(gPenta(6 - arp), 70); arp--; arpAt = now + 75; }
  if (magicShakes() != shakes) { shakes = magicShakes(); quietAt = now; swirl(); }
  if (in.down) { if (lx >= 0) rubLen += hypotf(in.x - lx, in.y - ly); lx = in.x; ly = in.y; if (!rubAt) rubAt = now; quietAt = now; }   // a rub
  else { lx = -1; rubLen = 0; rubAt = 0; }
  if (rubAt && now - rubAt > 1200) { rubAt = now; rubLen = 0; }
  if (rubLen > 360 && fog > 0.5f) { rubLen = 0; swirl(); }
  float ax = 0, ay = 0; bool tilt = magicTilt(ax, ay);
  if (tilt) { if (tb == 9) tb = ax; tb += (ax - tb) * min(1.0f, 0.08f * in.dt); }
  bool live = false; for (auto &c : cm) live |= c.on;
  if (live) {
    settle -= in.dt;
    for (auto &c : cm) if (c.on) { c.a += c.va * in.dt; c.va = max(0.35f, c.va - 0.3f * in.dt); if (settle < 0) c.on = 0; }   // the snow settles: charms sink away
    if (settle < 0) Serial.printf("StoryPin: [globe] settled got=%d of %d\n", got, wave);
  } else fog = min(1.0f, fog + in.dt / 4);
  fogShown += (fog - fogShown) * min(1.0f, in.dt * 6);
  fogMelt = max(0.0f, fogMelt - in.dt / 0.45f);   // WHY eased: the fog melts away, not gone in one frame
  while (fogBaked < (int)(fog * 4) && fogMelt <= 0) gStill(fogPaint, fogBaked++, false);   // and settles back a step at a time
  for (auto &f : fl) {
    f.vx *= max(0.0f, 1 - 0.8f * in.dt); f.vy += (40 - f.vy) * min(1.0f, in.dt);   // the swirl slows; the snow falls
    if (tilt) f.vx += (ax - tb) * 200 * in.dt;
    f.x += f.vx * in.dt; f.y += f.vy * in.dt;
    float dx = f.x - CX, dy = f.y - CY, d = sqrtf(dx * dx + dy * dy), lim = GR - 12;
    if (d > lim) {                                 // off the glass, like real snow, not back to the top
      float nx = dx / d, ny = dy / d, vn = f.vx * nx + f.vy * ny;
      f.x = CX + nx * lim; f.y = CY + ny * lim;
      if (vn > 0) { f.vx -= 1.6f * vn * nx; f.vy -= 1.6f * vn * ny; }
      if (ny > 0.9f && fabsf(f.vx) < 30) { float a = gRand() * 6.283f; f.x = CX + 60 * cosf(a); f.y = CY - 60 + 30 * sinf(a); f.vy = 20; }   // settled at the bottom: lifted back gently
    }
  }
}
static void cpos(const Charm &c, int &x, int &y) { x = CX + (int)(c.r * cosf(c.a)); y = CY + (int)(c.r * 0.85f * sinf(c.a)); }
static void tap(int16_t x, int16_t y) {
  quietAt = millis();
  for (auto &c : cm) {
    if (!c.on) continue;
    int px, py; cpos(c, px, py);
    if ((x - px) * (x - px) + (y - py) * (y - py) > 56 * 56) continue;
    c.on = 0; got++;
    int n = c.kind == 2 ? 5 : c.kind == 1 ? 3 : 1;
    if (got == wave) n += 3;                       // the whole swirl: a bonus
    points += n; pop(px, py, n);
    gBlip(got == wave ? 1568 : gPenta(min(9, 2 + got * 2)), got == wave ? 160 : 120);
    if (got == wave) Serial.printf("StoryPin: [globe] full swirl points=%d\n", points);
    return;
  }
  ripX = x; ripY = y; ripAt = millis() | 1; gBlip(659, 45);   // WHY drawn here: a game has no tap ripples of its own
  if (fog > 0.5f && ++taps % 3 == 0) swirl();       // three taps on the snow whirl it too
}
static void draw() {
  uint32_t t = millis(); int L = gLook();
  if (fogMelt > 0.02f) for (int k = 0; k < 6; k++) fxDisc(FOGX[k], FOGY[k], 62, 0xDEFB, (int)(110 * fogMelt));
  int nf = fog > 0.5f && fogMelt <= 0 ? 6 : 24;     // settled: a few flakes still drifting, so the globe stays alive
  for (auto &f : fl) if (nf-- > 0) fxStar((int)f.x, (int)f.y, 3, L == 2 ? 0xFDB8 : L == 3 ? gRainbow((int)f.x) : 0xFFFF, 220);
  for (auto &c : cm) {
    if (!c.on) continue;
    int x, y; cpos(c, x, y); uint16_t col = KC[L][c.kind];
    float s = settle < 1 ? max(0.0f, settle) : 1;    // settling: it shrinks and fades into the snow
    int a = (int)(255 * s), sz = max(2, (int)(14 * (0.4f + 0.6f * s)));
    fxDisc(x, y, (int)(30 * s) + 4, col, a / 3);
    if (c.kind == 0) { fxStar(x, y, sz + 6, col, a); fxStar(x, y, sz / 2 + 2, 0xFFFF, a); }
    else if (c.kind == 1) { fxDisc(x, y - 3, sz, col, a); fxDisc(x, y + 9, sz / 2 + 2, col, a); fxStar(x, y + 14, 4, 0xFFF4, a); }
    else { float tx = -sinf(c.a), ty = 0.85f * cosf(c.a);   // the comet's tail trails behind it as it goes round
           for (int k = 1; k <= 6; k++) fxDisc(x - (int)(tx * k * 8), y - (int)(ty * k * 8), 8 - k, gRainbow(k), (220 * a) >> 8);
           fxDisc(x, y, sz, 0xFFFF, a); fxStar(x, y, sz / 2 + 2, 0xFFFF, a); }
  }
  if (ripAt && t - ripAt < 350) { float u = (t - ripAt) / 350.0f; fxRing(ripX, ripY, 10 + (int)(30 * u), 0xFFFF, (int)(220 * (1 - u)));
    for (int k = 0; k < 4; k++) fxStar(ripX + (int)(26 * u * cosf(k * 1.571f + 0.7f)), ripY + (int)(26 * u * sinf(k * 1.571f + 0.7f)), 3, 0xFFFF, (int)(230 * (1 - u))); }
  if (t - quietAt > 4000 && fog > 0.5f) {            // the hint: a little charm shakes, rests, shakes
    float env = max(0.0f, sinf(t / 500.0f)); int dx = (int)(18 * env * sinf(t / 70.0f));
    fxDisc(CX + dx, 200, 26, 0xFFF4, 200); fxRing(CX + dx, 200, 26, 0xFEA0, 230);
    fxDisc(CX - 60, 200, 4, 0xFFFF, 60 + (int)(140 * env)); fxDisc(CX + 60, 200, 4, 0xFFFF, 60 + (int)(140 * env));
  }
  for (auto &p : pops) gPop(p.x, p.y, p.n, t - p.at, p.n >= 3 ? 0xFEA0 : 0xFFFF);
}
static int score() { return points; }
void globeDemo(float t) {                          // the charm shakes, the fog clears, a finger taps a star
  int dx = t < 0.3f ? (int)(22 * sinf(t * 90)) : 0;
  fxRing(CX + dx, CY, GR, 0xFFFF, 120);
  if (t < 0.35f) for (int k = 0; k < 5; k++) fxDisc(CX + dx + (k - 2) * 60, CY, 40, 0xDEFB, 110);
  else if (t < 0.85f) { fxStar(300, 230, 20, 0xFEA0, 255); fxDisc(300, 230, 36, 0xFFFF, (int)(t * 100)); fxRing(300, 230, 24, 0xFFFF, 230); }
  else for (int k = 0; k < 8; k++) fxStar(300 + (int)((t - 0.85f) * 300 * cosf(k * 0.785f)), 230 + (int)((t - 0.85f) * 300 * sinf(k * 0.785f)), 7, 0xFEA0, 230);
}
extern const GameDef GAME_GLOBE;
const GameDef GAME_GLOBE = {"globe", 35, 0x10A6, 0x2945, begin, step, draw, tap, score, nullptr, nullptr, nullptr};
