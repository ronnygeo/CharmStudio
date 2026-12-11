// REF: CONTRACTS §2aa (v1.21) — a game's demo: before the 3-2-1, a ghost finger acts out the move on a dimmed board,
// so the child sees what to do instead of being told. Every demo loops over DEMO_P ms; t is 0..1 through the loop.
#include "games.h"
#include "tapfx.h"

static const uint16_t GOLD = 0xFEA0, CREAM = 0xFFF4, WHITE = 0xFFFF, DIM = 0x4A6D, ELF = 0x2CCB, BROWN = 0xC4A3;
static float ease(float a) { a = constrain(a, 0.0f, 1.0f); return a * a * (3 - 2 * a); }
static float seg(float t, float a, float b) { return ease((t - a) / (b - a)); }
static int mix(int a, int b, float u) { return a + (int)((b - a) * u); }
static void finger(int x, int y, bool press) { fxDisc(x, y, 36, WHITE, 80); gBall(x, y, 14, CREAM); if (press) fxRing(x, y, 24, WHITE, 230); }
static void tapAt(int x, int y, float t, float at) {         // a finger that comes down at `at` and lifts again
  if (t < at - 0.14f || t > at + 0.16f) return;
  finger(x, y, t >= at && t < at + 0.1f);
  if (t >= at) fxRing(x, y, 24 + (int)((t - at) * 260), WHITE, max(0, 220 - (int)((t - at) * 1400)));
}
static void burst(int x, int y, float u, uint16_t c) { if (u <= 0 || u > 1) return; for (int k = 0; k < 8; k++) { float a = k * 0.785f; fxStar(x + (int)(cosf(a) * u * 60), y + (int)(sinf(a) * u * 60), 8, c, (int)(255 * (1 - u))); } }
static void spark(int x, int y) { fxDisc(x, y, 26, GOLD, 120); gBall(x, y, 11, GOLD); }

static void catchDemo(float t) {
  int bx = mix(160, 300, seg(t, 0.05f, 0.5f));
  gBar(bx - 42, 346, 84, 24, BROWN); gBar(bx - 46, 342, 92, 7, 0xE608);
  if (t < 0.72f) { int sy = mix(110, 338, t / 0.72f); fxDisc(300, sy, 30, GOLD, 120); gBall(300, sy, 10, GOLD); fxStar(300, sy, 22, CREAM, 255); }
  else burst(300, 330, (t - 0.72f) * 4, GOLD);
  finger(mix(160, 300, seg(t, 0, 0.45f)), 412, t < 0.85f);
}
static void biscuit(int x, int y) { gBar(x - 38, y - 8, 76, 17, BROWN); gBall(x - 14, y, 3, 0x8B26); gBall(x + 12, y - 2, 3, 0x8B26); }
static void stackDemo(float t) {
  gBar(163, 372, 140, 10, WHITE); biscuit(233, 356); biscuit(233, 338);
  int x = mix(110, 233, seg(t, 0, 0.32f)), y = t < 0.36f ? 142 : mix(142, 320, seg(t, 0.36f, 0.58f));
  gBar(x - 46, 159, 92, 5, 0x9DBE); fxStar(x - 46, 161, 5, CREAM, 255); fxStar(x + 46, 161, 5, CREAM, 255);   // the game's own floating tray
  for (int gy = 174; gy < 320; gy += 14) fxBlend(233, gy, WHITE, 120);                                     // and its line over the plate
  biscuit(x, y);
  if (t > 0.6f) burst(233, 318, (t - 0.6f) * 3, GOLD);
  tapAt(233, 250, t, 0.36f);
}
static void rallyDemo(float t) {
  gBar(193, 135, 80, 14, ELF);                               // the elf's cushion
  int px = mix(170, 290, seg(t, 0, 0.4f));
  gBar(px - 60, 329, 120, 14, GOLD);
  if (t < 0.5f) spark(mix(330, 292, t * 2), mix(170, 314, t * 2)); else spark(mix(292, 233, (t - 0.5f) * 2), mix(314, 160, (t - 0.5f) * 2));
  finger(px, 412, true);
}
static void wallDemo(float t) {                   // the wall's own lanterns are on the board: light one of them (279, 250)
  if (t > 0.78f) { fxDisc(279, 250, 36, GOLD, 150); gBall(279, 250, 16, GOLD); }
  int px = mix(190, 290, seg(t, 0, 0.4f));
  gBar(px - 62, 345, 124, 14, GOLD); gBar(px - 56, 347, 112, 4, CREAM, 160);   // the game's gold cushion
  if (t < 0.42f) spark(mix(200, 290, t / 0.42f), mix(300, 332, t / 0.42f)); else if (t < 0.78f) spark(mix(290, 279, (t - 0.42f) / 0.36f), mix(332, 268, (t - 0.42f) / 0.36f));
  burst(279, 250, (t - 0.78f) * 4, GOLD);
  finger(px, 412, true);
}
static void puffDemo(float t) {
  gBar(229, 382, 8, 40, BROWN); fxStar(233, 378, 12, GOLD, 255);   // the wand
  if (t < 0.62f) { gBall(300, 176, 26, 0xDEFB); gBall(326, 164, 30, 0xDEFB); gBall(350, 178, 22, 0xDEFB); }
  else for (int k = 0; k < 7; k++) fxStar(290 + k * 11, 170 + (int)((t - 0.62f) * 300) + (k % 3) * 14, 6, WHITE, 255);
  for (int k = 0; k < 3; k++) { float u = (t - 0.18f - k * 0.12f) / 0.3f; if (u > 0 && u < 1) spark(mix(233, 322, u), mix(370, 176, u)); }
  if (t > 0.08f) finger(322, 250, t < 0.6f);
}
static void echoDemo(float t) {
  static const int PX[4] = {150, 316, 150, 316}, PY[4] = {180, 180, 322, 322};
  for (int k = 0; k < 4; k++) {
    bool lit = (k == 0 && ((t > 0.05f && t < 0.2f) || (t > 0.6f && t < 0.72f))) || (k == 3 && ((t > 0.25f && t < 0.4f) || (t > 0.8f && t < 0.92f)));
    if (lit) fxDisc(PX[k], PY[k], 70, GOLD, 150);
    gBall(PX[k], PY[k], 46, lit ? GOLD : DIM); fxStar(PX[k], PY[k], 14, lit ? WHITE : 0x955B, 220);
  }
  if (t < 0.45f) fxRing(233, 251, 20 + (int)(20 * sinf(t * 30)), CREAM, 160);   // listen...
  tapAt(150, 180, t, 0.6f); tapAt(316, 322, t, 0.8f);          // ...then play it back
}
static void sledDemo(float t) {
  float a = t < 0.33f ? -0.26f * seg(t, 0, 0.15f) : t < 0.66f ? -0.26f + 0.52f * seg(t, 0.33f, 0.48f) : 0.26f * (1 - seg(t, 0.66f, 0.76f));
  fxRing(233, 230, 44, CREAM, 220); fxRing(233, 230, 43, CREAM, 160);                       // the charm, round, tipping
  for (int k = -5; k <= 5; k++) fxDisc(233 + (int)(k * 7 * cosf(a)), 230 + (int)(k * 7 * sinf(a)), 3, GOLD, 220);
  fxDisc(233 + (int)(36 * sinf(a)), 230 - (int)(36 * cosf(a)), 5, CREAM, 255);
  int lane = t < 0.2f ? 0 : t < 0.5f ? -1 : 1, sx = 233 + lane * 100, sy = 330 - (t > 0.8f ? (int)(50 * sinf((t - 0.8f) * 15.7f)) : 0);
  gBar(sx - 30, sy, 60, 10, 0xF8A6); gBar(sx - 34, sy + 12, 68, 4, CREAM); fxStar(sx, sy - 10, 8, GOLD, 255);
  if (t > 0.7f) finger(233, mix(420, 340, seg(t, 0.72f, 0.88f)), t < 0.9f);   // and a swipe up to hop
}
static void skyDemo(float t) {
  int lx = mix(150, 320, t); bool lit = t > 0.6f;
  if (lit) fxDisc(lx, 218 - (int)((t - 0.6f) * 80), 36, GOLD, 150);
  gBall(lx, 218 - (lit ? (int)((t - 0.6f) * 80) : 0), 18, lit ? GOLD : DIM);
  if (t > 0.36f && t < 0.6f) spark(252, mix(392, 228, (t - 0.36f) / 0.24f));
  tapAt(252, 400, t, 0.35f);
}
static void harpDemo(float t) {
  static const int LX[3] = {106, 233, 360};
  for (int k = 0; k < 3; k++) { bool lit = k == 1 && t > 0.55f && t < 0.75f; if (lit) fxDisc(LX[k], 330, 70, GOLD, 150); gBall(LX[k], 330, 46, lit ? GOLD : DIM); fxRing(LX[k], 330, 52, 0x955B, 180); }
  if (t < 0.56f) fxStar(233, mix(124, 300, t / 0.56f), 14, WHITE, 255);
  tapAt(233, 330, t, 0.55f);
}
static void card(int k, bool up, bool gold, uint16_t ring) {
  static const int CX[6] = {105, 233, 361, 105, 233, 361}, CY[6] = {192, 192, 192, 316, 316, 316};
  if (!up) { gBall(CX[k], CY[k], 55, 0x4A6D); gBall(CX[k], CY[k], 51, 0x2949); fxStar(CX[k], CY[k], 10, GOLD, 200); return; }
  gBall(CX[k], CY[k], 55, gold ? GOLD : CREAM); gBall(CX[k], CY[k], 50, 0x2126); fxStar(CX[k], CY[k], 20, ring, 255);
}
static void pairsDemo(float t) {
  for (int k = 0; k < 6; k++) card(k, (k == 0 && t > 0.15f) || (k == 4 && t > 0.4f), t > 0.55f && (k == 0 || k == 4), GOLD);
  tapAt(105, 192, t, 0.15f); tapAt(233, 316, t, 0.4f);
  burst(169, 254, (t - 0.55f) * 3, GOLD);
}
static void duoDemo(float t) {
  bool pip = t >= 0.5f;
  gDuoBadge(120, 102, false, !pip, t > 0.3f ? 1 : 0, 15, 160, 88, 5); gDuoBadge(346, 102, true, pip, t > 0.82f ? 1 : 0, 15, 306, 88, 5);
  for (int k = 0; k < 6; k++) {
    bool up = (k == 0 && t > 0.1f) || (k == 3 && t > 0.25f) || (k == 1 && t > 0.6f) || (k == 5 && t > 0.75f);
    card(k, up, (k == 0 || k == 3) ? t > 0.3f : t > 0.82f, (k == 1 || k == 5) ? ELF : GOLD);
  }
  tapAt(105, 192, t, 0.1f); tapAt(105, 316, t, 0.25f);         // your go...
  if (t > 0.58f && t < 0.68f) fxRing(233, 192, 60, ELF, 230);  // ...then the elf's
  if (t > 0.73f && t < 0.83f) fxRing(361, 316, 60, ELF, 230);
}
static void trailDemo(float t) {
  float u = seg(t, 0, 0.7f);
  for (int k = 0; k <= 24; k++) { float v = u * k / 24; int x = mix(130, 330, v), y = 360 - (int)(180 * v) + (int)(40 * sinf(v * 6.28f)); fxDisc(x, y, 9, 0xF8A6, 60 + k * 7); }
  if (t < 0.7f) fxStar(330, 180, 18, GOLD, 255); else burst(330, 180, (t - 0.7f) * 3.5f, GOLD);
  finger(mix(130, 330, u), 360 - (int)(180 * u) + (int)(40 * sinf(u * 6.28f)), t < 0.75f);
}

void breezeDemo(float t); void globeDemo(float t); void peekDemo(float t);   // in their games
bool gDemo(const char *id, uint32_t ms) {
  float t = (ms % DEMO_P) / (float)DEMO_P;
  struct { const char *id; void (*f)(float); } D[] = {{"catch", catchDemo}, {"stack", stackDemo}, {"rally", rallyDemo}, {"wall", wallDemo},
    {"puff", puffDemo}, {"echo", echoDemo}, {"sled", sledDemo}, {"sky", skyDemo}, {"harp", harpDemo}, {"pairs", pairsDemo}, {"duo", duoDemo}, {"trail", trailDemo},
    {"breeze", breezeDemo}, {"globe", globeDemo}, {"peek", peekDemo}};
  for (auto &d : D) if (!strcmp(d.id, id)) { d.f(t); return true; }
  return false;
}
