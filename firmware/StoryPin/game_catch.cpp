// REF: CONTRACTS §2aa — Star Catch: slide the basket under the falling stars. A big gold one counts three. Score:
// stars caught. WHY a missed star stays shining in the snow: one that fades out reads as one that died.
#include "games.h"
#include "tapfx.h"

struct Star { float x, y, vx, vy; uint8_t on, gold; };
static const int N = 8, BY = 350, BH = 46, LAND = 24, TOP = 120;
static Star st[N];
static int16_t landX[LAND]; static int landed;
static float basket, nextAt, lastTo;
static int got, gotX, gotN, miss, run; static uint32_t gotMs;   // miss: into the snow lately (0..5); run: caught in a row

// gold: 0 a star, 1 a gold star (3), 2 the look's own (look 1 a rainbow comet: 5; look 2 a present: 2).
static void drop(float to, float t) {
  for (auto &s : st) if (!s.on) {
    float fall = (120 + t * 1.8f) * (miss >= 3 ? 0.8f : 1.0f), r = gRand();   // WHY: three missed, the sky slows a little
    s.x = constrain(to + (gRand() - 0.5f) * 160, 100.0f, 366.0f);   // GOT: from anywhere it fell on steep diagonals
    s.y = TOP; s.vy = fall; s.vx = (to - s.x) / ((BY - TOP) / fall); s.on = 1;
    s.gold = gLucky(0.14f) ? 1 : (gLook() == 1 && r > 0.92f) || (gLook() == 2 && r > 0.8f) ? 2 : 0;
    return;
  }
}
static int worth(const Star &s) { return s.gold == 1 ? 3 : s.gold == 2 ? (gLook() == 1 ? 5 : 2) : 1; }
static void begin() { memset(st, 0, sizeof st); basket = lastTo = 233; nextAt = 0.4f; got = landed = miss = run = gotN = 0; gotMs = 0; }
static void step(const GameIn &in) {
  if (in.down && in.y > 900) { float low = -1; for (auto &s : st) if (s.on && s.y > low) { low = s.y; basket = s.x; } }   // tests: under the lowest star
  else {
    bool lost; basket = gSlide(in, basket, &lost);
    // REF: CONTRACTS §2aa (v1.21) — the chip loses a light finger for up to 2 s: then the basket drifts to the lowest star.
    if (lost) { float low = -1, to = basket; for (auto &s : st) if (s.on && s.y > low) { low = s.y; to = s.x; } basket = gAssist(basket, to, in.dt); }
  }
  int x0, x1; gSpan(BY, 8, x0, x1); basket = constrain(basket, (float)(x0 + BH), (float)(x1 - BH));
  float t = in.ms / 1000.0f;
  nextAt -= in.dt;
  if (nextAt <= 0) {                                          // the next star: from the top, aimed where a hand can get to in time
    float to = constrain(lastTo + (gRand() - 0.5f) * 360, 70.0f, 396.0f); lastTo = to;
    drop(to, t);
    if (gLook() == 3) drop(constrain(to + (to < 233 ? 64.0f : -64.0f), 70.0f, 396.0f), t);   // look 3: a shower, two at a time
    nextAt = max(0.55f, 1.1f - t * 0.012f) * (gLook() == 3 ? 1.35f : 1.0f);
  }
  for (auto &s : st) {
    if (!s.on) continue;
    s.x += s.vx * in.dt; s.y += s.vy * in.dt;
    if (s.y >= BY - 12 && s.y <= BY + 14 && fabsf(s.x - basket) <= BH + (miss >= 3 ? 16 : 8)) {
      s.on = 0; gotN = worth(s); got += gotN; gotMs = millis(); gotX = (int)s.x; miss = max(0, miss - 1); run++;
      gBlip(s.gold == 2 ? 1319 : s.gold ? 1047 : gPenta(min(run, 8)), s.gold ? 160 : 70);   // a run of catches climbs the scale
    }
    else if (s.y > gGround((int)s.x) - 2) { s.on = 0; landX[landed++ % LAND] = (int16_t)s.x; miss = min(5, miss + 1); run = 0; }   // into the snow, where it goes on shining
  }
}
static void draw() {
  for (int k = 0; k < min(landed, LAND); k++) fxStar(landX[k], gGround(landX[k]) + 6, 5 + (int)((millis() / 300 + k) % 3), 0xFEA0, 230);
  for (auto &s : st) {
    if (!s.on) continue;
    if (s.gold == 2 && gLook() == 2) { fxDisc((int)s.x, (int)s.y, 26, 0xFFF4, 110); gPresent((int)s.x, (int)s.y, 14, 0xF8A6, 0xFEA0); continue; }
    if (s.gold == 2) {                                         // the rainbow comet: its colours run down the tail
      for (int k = 6; k >= 1; k--) fxDisc((int)(s.x - s.vx * k * 0.06f), (int)(s.y - s.vy * k * 0.06f), 17 - k, gRainbow(k + millis() / 90), 220 - k * 25);
      fxDisc((int)s.x, (int)s.y, 32, 0xFFF4, 140); gBall((int)s.x, (int)s.y, 15, gRainbow(millis() / 90)); gBall((int)s.x, (int)s.y, 6, 0xFFFF); continue;
    }
    int sz = s.gold ? 13 : 9; uint16_t c = s.gold ? 0xFEA0 : 0xFFF4;
    fxDisc((int)s.x, (int)s.y, sz * 2, c, 140); for (int w = -1; w <= 1; w++) { fxStar((int)s.x + w, (int)s.y, sz, c, 255); fxStar((int)s.x, (int)s.y + w, sz, c, 255); } gBall((int)s.x, (int)s.y, sz / 3, 0xFFFF);
  }
  uint32_t age = millis() - gotMs;
  int b = (int)basket, dip = gotMs && age < 160 ? 5 - (int)(age / 32) : 0;   // a catch dips the basket a little
  for (int y = 0; y < 26; y++) { int half = BH - y * y / 26; gBar(b - half, BY - 6 + dip + y, 2 * half, 2, y < 5 ? 0xD5A8 : 0xA3A4); }   // a round basket, wide at the rim
  gBar(b - BH - 3, BY - 9 + dip, 2 * BH + 6, 6, 0xF6CE);
  if (gotMs && age < 260) fxRing(gotX, BY - 14, 10 + (int)age / 14, 0xFFF4, 220);   // a ring where it landed
  if (gotMs) gPop(gotX, BY - 20, gotN, age, gotN > 1 ? 0xFEA0 : 0xFFF4);
  if (run >= 5 && run % 5 == 0 && age < 700) for (int k = 0; k < 8; k++) { float a = k * 0.785f + age / 200.0f; fxStar(b + (int)((BH + 18) * cosf(a)), BY + 6 + (int)(30 * sinf(a)), 8, 0xFEA0, 255 - (int)(age / 3)); }   // five in a row
}
static int score() { return got; }
extern const GameDef GAME_CATCH;
const GameDef GAME_CATCH = {"catch", 35, 0x0885, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
