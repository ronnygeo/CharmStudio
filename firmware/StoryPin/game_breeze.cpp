// REF: CONTRACTS §2aa (v1.24) — Wish Breeze: a wish-seed rests over a starry flower; the child's
// breath on the charm (or a finger held low) lifts it, a lean or the finger steers it through rings in the sky.
// Side rings 1, the high middle one 3, a rainbow ring 5. A seed that drifts off twinkles away; a new one blooms.
#include "games.h"
#include "findmore.h"
#include "magic.h"
#include "tapfx.h"

struct Ring { float x, y, x0; uint8_t pts; };
static Ring rg[3];
static const int FX = 233, FY = 392, REST = 360;   // the flower, and where a seed floats when nobody blows
static float sx, sy, svx, svy, prevY, lift, tb, wob, rShown = 38; static bool live;
static int points, misses, popN, popX, popY, ringR; static uint32_t popAt, bornAt, quietAt, goneAt;
static float goneX, goneY;

static void seed() { sx = FX; sy = REST; prevY = sy; svx = svy = 0; live = true; bornAt = millis();
  rg[0].pts = rg[2].pts = 1; if (gLucky(gLook() == 3 ? 0.35f : 0.15f)) rg[gRand() < 0.5f ? 0 : 2].pts = 5; }
static void begin() {
  rg[0] = {130, 200, 130, 1}; rg[1] = {233, 150, 233, 3}; rg[2] = {336, 200, 336, 1};
  points = misses = popN = 0; popAt = goneAt = 0; lift = 0; tb = 9; wob = 0; ringR = 38; rShown = 38; quietAt = millis();
  seed(); blowStart();
}
static void end() { blowStop(); }
static void step(const GameIn &in) {
  float br = blowLevel();
  lift += (br - lift) * min(1.0f, in.dt * 8);
  bool push = in.down && in.y > 200;              // a finger held low lifts it like a breath
  if (lift > 0.12f || in.down) quietAt = millis();
  float ax, ay;
  if (magicTilt(ax, ay)) { if (tb == 9) tb = ax; tb += (ax - tb) * min(1.0f, 0.1f * in.dt); svx += (ax - tb) * 900 * in.dt; }
  if (in.down) svx = (in.x - sx) * 3;             // the finger steers: the seed leans after it
  if (!in.down && sy >= REST - 4) svx += (FX - sx) * 1.5f * in.dt;   // resting: it drifts back over the flower
  svx *= max(0.0f, 1 - 1.5f * in.dt); svx = constrain(svx, -220.0f, 220.0f);
  // WHY a soft start and inertia: a hard 0.08 threshold and a set speed made it jitter and snap
  float soft = constrain((lift - 0.04f) / 0.12f, 0.0f, 1.0f) * lift;
  float up = 230 * max(soft, push ? 0.75f : 0.0f);
  float want = up > 0 ? -(30 + up) : (sy < REST ? 26 : 0);   // nobody blowing: it sinks back to float over the flower
  svy += (want - svy) * min(1.0f, in.dt * 5);
  float vy = svy;
  wob += in.dt;
  if (!live) { if (millis() - goneAt > 450) seed(); return; }
  prevY = sy; sx += svx * in.dt + sinf(wob * 2.1f) * 10 * in.dt; sy += vy * in.dt;
  if (sy > REST) { sy = REST; if (svy > 0) svy = 0; }
  for (auto &r : rg) {                            // rings bob; after two misses they widen and lean toward the seed
    r.y += sinf(wob * 1.3f + r.x0) * 6 * in.dt;
    float to = misses >= 2 ? r.x0 + constrain(sx - r.x0, -30.0f, 30.0f) : r.x0;
    r.x += (to - r.x) * min(1.0f, in.dt);
  }
  rShown += ((misses >= 2 ? 48 : 38) - rShown) * min(1.0f, in.dt * 3); ringR = (int)(rShown + 0.5f);   // the rings widen, not snap
  for (auto &r : rg) if (prevY > r.y && sy <= r.y && fabsf(sx - r.x) < ringR) {
    points += r.pts; popN = r.pts; popX = (int)r.x; popY = (int)r.y; popAt = millis(); misses = 0;
    gBlip(gPenta(r.pts == 5 ? 7 : r.pts == 3 ? 5 : 2 + (int)(gRand() * 2)), 140);
    live = false; goneAt = millis(); goneX = r.x; goneY = r.y; return;
  }
  if (sy < 96 || !gInside(sx, sy, 16)) { misses++; live = false; goneAt = millis(); goneX = sx; goneY = sy; gBlip(440, 60); }
}
static void seedDraw(int x, int y, float a) {
  int L = gLook(); uint32_t t = millis();
  if (L == 1) { fxRing(x, y, 14, gRainbow(t / 200), (int)(220 * a)); fxRing(x, y, 12, 0xFFFF, (int)(120 * a)); fxStar(x - 5, y - 5, 3, 0xFFFF, (int)(255 * a)); return; }
  if (L == 2) { int f = (int)(6 * fabsf(sinf(t / 90.0f))); gBall(x - 8, y - f / 2, 8 - f / 3, 0xCD1F); gBall(x + 8, y - f / 2, 8 - f / 3, 0xCD1F); gBall(x, y, 3, 0xFEA0); return; }
  if (L == 3) { fxStar(x, y, 12, gRainbow(t / 150), (int)(255 * a)); fxStar(x, y, 6, 0xFFFF, (int)(255 * a)); return; }
  for (int k = 0; k < 8; k++) { float q = k * 0.785f + t / 900.0f; fxDisc(x + (int)(11 * cosf(q)), y + (int)(11 * sinf(q)), 2, 0xFFFF, (int)(220 * a)); }
  fxDisc(x, y, 5, 0xFFF4, (int)(255 * a)); fxDisc(x, y + 10, 2, 0x8B26, (int)(255 * a));
}
static void draw() {
  uint32_t t = millis();
  for (int k = 0; k < 6; k++) { float q = k * 1.047f; gBall(FX + (int)(16 * cosf(q)), FY + (int)(10 * sinf(q)), 9, k & 1 ? 0xFEA0 : 0xFDB8); }   // the flower
  gBall(FX, FY, 7, 0xFFF4);
  for (auto &r : rg) {
    uint16_t c = r.pts == 5 ? gRainbow(t / 160) : r.pts == 3 ? 0xFFF4 : 0xFEA0;
    for (int w = 0; w < 3; w++) fxRing((int)r.x, (int)r.y, ringR + w, c, 230 - w * 60);
    if (r.pts >= 3) for (int k = 0; k < 4; k++) { float q = k * 1.571f + t / 700.0f; fxStar((int)r.x + (int)((ringR + 8) * cosf(q)), (int)r.y + (int)((ringR + 8) * sinf(q)), 5, c, 220); }
  }
  if (live) {
    if (lift > 0.1f) for (int k = 0; k < 2 + (int)(8 * lift); k++) { int age = (int)((t / 14 + k * 29) % 50); fxStar((int)sx + (int)(18 * sinf(k * 1.9f + age * 0.15f)), (int)sy + 18 + age * 2, 3, 0xFFFF, 220 - age * 4); }   // the breath under it
    float b = min(1.0f, (t - bornAt) / 350.0f);      // a new seed blooms up out of the flower
    seedDraw((int)sx, (int)(FY + (sy - FY) * b), b);
  } else {
    float u = (t - goneAt) / 450.0f;               // twinkles away into starlight
    for (int k = 0; k < 6; k++) fxStar((int)goneX + (int)(u * 40 * cosf(k * 1.047f)), (int)goneY + (int)(u * 40 * sinf(k * 1.047f)), 5, 0xFFF4, (int)(255 * (1 - u)));
  }
  if (millis() - quietAt > 3000) {                // the hint: soft puffs rise from the flower
    for (int k = 0; k < 3; k++) { int u = (int)((t / 18 + k * 20) % 60); fxDisc(FX - 10 + k * 10, FY + 30 - u, 6 - u / 12, 0xFFFF, 200 - u * 3); }
  }
  gPop(popX, popY, popN, t - popAt, popN >= 3 ? 0xFEA0 : 0xFFFF);
}
static int score() { return points; }
void breezeDemo(float t) {                         // a finger held low; the seed rises through the middle ring
  float u = t < 0.15f ? 0 : min(1.0f, (t - 0.15f) / 0.6f);
  for (int w = 0; w < 3; w++) fxRing(233, 150, 38 + w, 0xFFF4, 230 - w * 60);
  int y = REST - (int)((REST - 120) * u);
  if (t < 0.8f) seedDraw(233, y, 1); else for (int k = 0; k < 8; k++) fxStar(233 + (int)((t - 0.8f) * 300 * cosf(k * 0.785f)), 150 + (int)((t - 0.8f) * 300 * sinf(k * 0.785f)), 7, 0xFEA0, 255 - (int)((t - 0.8f) * 1200));
  fxDisc(233, 420, 36, 0xFFFF, 80); gBall(233, 420, 14, 0xFFF4); if (t > 0.1f && t < 0.8f) fxRing(233, 420, 24, 0xFFFF, 230);
}
extern const GameDef GAME_BREEZE;
const GameDef GAME_BREEZE = {"breeze", 35, 0x18AB, 0x3C8C, begin, step, draw, nullptr, score, nullptr, nullptr, end};
