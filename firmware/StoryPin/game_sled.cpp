// REF: CONTRACTS §2aa — Star Sled: a toy sled with a lantern runs down a snowy hill in three lanes. Swipe left and
// right or tap a lane to go there; swipe up (or tap its own lane) to hop. Stars score; a gold one counts three. A snowdrift
// is a soft bump: a puff of snow and a slower sled for a moment. Nothing chases it, nothing crashes, nobody rides it.
#include "games.h"
#include "tapfx.h"
#include "magic.h"

struct Thing { float d; int8_t lane; uint8_t kind, on; };    // d: 1 far .. 0 here; kind 0 star, 1 gold, 2 drift, 3 the look's own
static const int HOR = 150, BOT = 372, N = 12;
static Thing th[N];
static int lane, pts, fx0, fy0; static float sx, hop, speed, slowT, nextAt, puffT, t;
static bool fdown, used; static uint32_t fat, getAt; static int bumps, run, getN;   // bumps: soft bumps lately; run: picked up in a row
static float base = 9, settle = 0, peak = 0; static int8_t band = 0;   // tilt: where it was held at the start (9: not read yet), the lean now

static float persp(float d) { return 1.0f / (1.0f + 4.0f * max(d, -0.15f)); }   // 1 here .. 0.2 far (never past the viewer)
static int yOf(float d) { return HOR + (int)((BOT - HOR) * (persp(d) - 0.2f) / 0.8f); }
static int xOf(int ln, float d) { return 233 + (int)(ln * 118 * persp(d)); }
static void paintHill(int) {                       // the slope and its lane lines, once, into the backdrop
  for (int y = HOR; y < BOT + 40; y++) { float p = (y - HOR) / (float)(BOT - HOR); int half = (int)(40 + 210 * p);
    gBar(233 - half, y, 2 * half, 1, y % 6 < 3 ? 0xDF3D : 0xD6FC); }
  for (int k = 0; k < 4; k++) for (int y = HOR + 4; y < BOT + 30; y += 3) { float p = (y - HOR) / (float)(BOT - HOR), w = 40 + 210 * p;
    fxBlend(233 + (int)((k * 2 - 3) / 3.0f * w), y, 0xA53F, 140); }
}
static void begin() { memset(th, 0, sizeof th); lane = 0; sx = 233; hop = 0; speed = 0.42f; slowT = puffT = t = 0; nextAt = 0.6f; pts = bumps = run = getN = 0; getAt = 0; fdown = used = false; base = 9; band = 0; peak = settle = 0; gStill(paintHill, 0, true); }
static void add(int ln, int kind) { for (auto &h : th) if (!h.on) { h = {1.0f, (int8_t)ln, (uint8_t)kind, 1}; return; } }
static void row() {                                // never more than one drift a row, and always a way past it
  int drift = t > 8 && gRand() < (bumps >= 2 ? 0.35f : 0.6f) ? (int)(gRand() * 2.99f) - 1 : 9;   // WHY: bumped twice, fewer drifts
  // The look's own: 1 a present (+2), 2 a gold ring to hop through (+2), 3 a rare rainbow star (+5).
  float own = gLook() == 1 ? 0.22f : gLook() == 2 ? 0.2f : gLook() == 3 ? 0.06f : 0;
  for (int ln = -1; ln <= 1; ln++) if (ln == drift) add(ln, 2); else { float r = gRand(); if (r < own) add(ln, 3); else if (r < 0.55f) add(ln, gLucky(0.12f) ? 1 : 0); }
}
static void move(int dir) { int was = lane; lane = constrain(lane + dir, -1, 1); if (lane != was) gBlip(dir < 0 ? 587 : 659, 50); }
// REF: CONTRACTS §2aa (v1.21) — tilt steers: a small lean (0.15 g, ~9°) moves a lane; easing back halfway is the
// middle, and where the hand eases back to becomes the new level. WHY: 0.26 g took a wrist twist, and a level fixed at the
// start never came back to the middle for a hand that had shifted.
static void tilt(float dt) {
  float tx, ty; if (!magicTilt(tx, ty)) return;
  if (base > 8) { base = tx; settle = 0.5f; return; }
  if (settle > 0) { settle -= dt; base += (tx - base) * min(1.0f, dt * 8); return; }   // how it is held to begin with
  float d = tx - base; int b = band;
  if (band == 0) { if (d > 0.15f) b = 1; else if (d < -0.15f) b = -1; }
  else {
    float s = d * band; peak = max(peak, s);
    if (s < -0.15f) b = -band;                     // straight over to the other side
    else if (s < 0.08f || s < peak * 0.5f) { b = 0; base = tx; }   // eased back: here is level now
  }
  if (b == band) return;
  band = b; peak = b ? d * b : 0;
  int was = lane; lane = b; if (lane != was) gBlip(b < was ? 587 : 659, 50);
  Serial.printf("StoryPin: [sled] tilt=%.2f base=%.2f lane=%d\n", tx, base, lane);
}
static void jump() { if (hop <= 0) { hop = 0.001f; gBlip(784, 80); } }

static void step(const GameIn &in) {
  t = in.ms / 1000.0f;
  // Input: a swipe while the finger is down acts at once; a short touch that barely moved is a tap.
  if (in.down && in.y > 900) { for (auto &h : th) if (h.on && h.kind == 2 && h.lane == lane && h.d < 0.25f) move(lane < 1 ? 1 : -1); }   // tests: dodge
  else if (in.down && !fdown) { fdown = true; used = false; fx0 = in.x; fy0 = in.y; fat = in.ms; }
  else if (in.down && !used) {
    int dx = in.x - fx0, dy = in.y - fy0;
    if (abs(dx) > 40 && abs(dx) > abs(dy)) { move(dx < 0 ? -1 : 1); used = true; }
    else if (dy < -40) { jump(); used = true; }
  } else if (!in.down && fdown) {
    fdown = false;
    if (!used && in.ms - fat < 400) { int to = fx0 < 180 ? -1 : fx0 > 286 ? 1 : 0;   // a tap on a lane goes there; on the same lane, a hop
      if (to == lane) jump(); else move(to - lane); }
  }
  tilt(in.dt);
  float v = speed * (slowT > 0 ? 0.55f : 1.0f);
  speed = min(0.85f, 0.42f + t * 0.011f) * (bumps >= 2 ? 0.8f : 1.0f);
  if (slowT > 0) slowT -= in.dt;
  if (puffT > 0) puffT -= in.dt;
  if (hop > 0) { hop += in.dt; if (hop > 0.6f) hop = 0; }
  sx += (xOf(lane, 0) - sx) * min(1.0f, in.dt * 14);
  if ((nextAt -= in.dt) <= 0) { row(); nextAt = max(0.62f, 1.05f - t * 0.01f) / (slowT > 0 ? 0.6f : 1.0f); }
  for (auto &h : th) {
    if (!h.on) continue;
    h.d -= v * in.dt;
    if (h.d < 0.04f && h.d > -0.06f && h.lane == lane) {
      bool up = hop > 0 && hop < 0.56f;            // WHY from 0: a hop just in time still clears it
      int got = 0;
      if (h.kind < 2) { got = h.kind ? 3 : 1; gBlip(h.kind ? 1047 : gPenta(min(run, 8)), h.kind ? 150 : 60); }
      else if (h.kind == 3 && gLook() == 2) { if (up) { got = 2; gBlip(1175, 120); } }   // not hopping: it passes over, no harm
      else if (h.kind == 3) { got = gLook() == 3 ? 5 : 2; gBlip(1319, 150); }
      else if (up) { got = 1; bumps = max(0, bumps - 1); gBlip(988, 90); }               // over it: a hop bonus
      else { h.on = 0; slowT = 0.9f; puffT = 0.5f; bumps = min(4, bumps + 1); run = 0; gBlip(330, 120); }   // a soft bump: snow puffs up
      if (got) { pts += got; h.on = 0; run++; getN = got; getAt = millis(); }
    }
    if (h.d < -0.12f) h.on = 0;
  }
}
static void draw() {
  for (int k = 0; k < 6; k++) {                    // little snow flecks rushing past: the hill is moving
    float d = fmodf(1.0f - t * speed * 1.4f + k / 6.0f, 1.0f); if (d < 0) d += 1.0f;   // GOT: fmodf keeps the sign; d -0.25 was a divide by zero
    int y = yOf(d);
    for (int s : {-1, 1}) fxDisc(233 + s * (int)(250 * persp(d) * 0.98f), y, 2 + (int)(3 * persp(d)), 0xFFFF, 200);
  }
  for (int pass = 0; pass < 2; pass++) for (auto &h : th) {   // far ones first
    if (!h.on || (pass == 0) != (h.d > 0.5f)) continue;
    int x = xOf(h.lane, h.d), y = yOf(h.d), s = (int)(30 * persp(h.d));
    if (h.kind == 2) { gBall(x, y - s / 3 + 2, s + 2, 0x9D7B); gBall(x, y - s / 3, s, 0xD71E); gBall(x - s * 2 / 3, y, s * 2 / 3, 0xBE5D); gBall(x + s * 2 / 3, y, s * 2 / 3, 0xBE5D); gBall(x - s / 3, y - s / 2, s / 3, 0xFFFF); }   // a soft blue-white mound
    else if (h.kind == 3 && gLook() == 1) gPresent(x, y - s, s / 2 + 3, 0xF8A6, 0xFFF4);
    else if (h.kind == 3 && gLook() == 2) { for (int w = 0; w < 3; w++) fxRing(x, y - s * 3 / 2, s + w, w == 1 ? 0xFFF4 : 0xFEA0, 240); }   // a hoop on the snow
    else { uint16_t c = h.kind == 3 ? gRainbow(millis() / 90) : h.kind ? 0xFD20 : 0xFE60; gBall(x, y - s, s / 2 + 3, 0xC380); gBall(x, y - s, s / 2 + 1, c); fxStar(x, y - s, s + 2, c, 255); gBall(x, y - s, max(2, s / 5), 0xFFF4); }   // WHY gold with a dark rim: pale stars vanished on snow
  }
  int x = (int)sx, lift = hop > 0 ? (int)(46 * sinf(hop / 0.6f * 3.1416f)) : 0, y = BOT - lift, lean = constrain((int)((xOf(lane, 0) - sx) * 0.12f), -10, 10);
  if (lift) fxDisc(x, BOT + 10, 28, 0x8C71, 90);                                           // its shadow on the snow
  gBar(x - 34, y - 6, 68, 12, 0xB3A6); gBar(x - 30, y - 18, 60, 10, 0xD4A8);              // runners and the seat
  gBar(x - 38, y + 6, 76, 5, 0x8B26); gBall(x + 38, y + 3, 5, 0x8B26);
  fxDisc(x + lean, y - 34, 22, 0xFEA0, 170); gBar(x + lean - 8, y - 46, 16, 22, 0xFEA0); gBall(x + lean, y - 35, 5, 0xFFF4);   // the lantern, leaning into a turn
  gPop(x, y - 60, getN, millis() - getAt, getN > 1 ? 0xFEA0 : 0xFFF4);
  if (puffT > 0) for (int k = 0; k < 7; k++) { float a = k * 0.9f; int r = (int)((0.5f - puffT) * 90); fxDisc(x + (int)(r * cosf(a)), y - 20 - (int)(r * 0.6f * fabsf(sinf(a))), 7, 0xFFFF, 200); }
}
static int score() { return pts; }
extern const GameDef GAME_SLED;
const GameDef GAME_SLED = {"sled", 40, 0x0886, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
