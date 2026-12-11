// REF: CONTRACTS §2aa — Sky Lanterns.
// WHY: Unlit lanterns look sleepy, not dark; lit ones float warmly upward instead of vanishing.
#include "games.h"
#include "tapfx.h"

struct Lantern { float x, y, vx; uint8_t on, lit, lane, gold; };   // gold: look 2's lantern worth 5
struct Spark { float x, y; uint8_t on; };
static const int LY[3] = {296, 218, 140}, NL = 6, NS = 5;
static Lantern lan[NL];
static Spark sp[NS];
static float nowT, spawnT, popT, tapT;
static int pts, misses, popX, popY, popVal, tapX, streak; static uint32_t popAt;

static void addLantern(int forceLane) {
  int lane = forceLane >= 0 ? forceLane : (nowT < 4.5f ? (int)(gRand() * 1.99f) : (int)(gRand() * 2.99f));
  int x0, x1; gSpan(LY[lane], 34, x0, x1);
  bool right = gRand() < 0.5f;
  float sx = right ? (float)x0 : (float)x1;
  for (auto &l : lan) if (l.on && !l.lit && l.lane == lane && fabsf(l.x - sx) < 165.0f) return;
  for (auto &l : lan) if (!l.on) {
    float spd = 40.0f + lane * 20.0f + (nowT > 10.0f ? min(44.0f, (nowT - 10.0f) * 1.8f) : 0.0f);
    l = {sx, (float)LY[lane], right ? spd : -spd, 1, 0, (uint8_t)lane, (uint8_t)(gLook() == 2 && gLucky(0.22f))};
    return;
  }
}

static void begin() {
  memset(lan, 0, sizeof lan); memset(sp, 0, sizeof sp);
  nowT = popT = tapT = 0.0f; spawnT = 0.6f; pts = misses = popVal = streak = 0; popAt = 0; popX = tapX = 233; popY = 218;
  addLantern(0); lan[0].x = 185.0f;
  addLantern(1); lan[1].x = 295.0f;
}

static void step(const GameIn &in) {
  nowT = in.ms / 1000.0f;
  if (popT > 0.0f) popT = max(0.0f, popT - in.dt);
  if (tapT > 0.0f) tapT = max(0.0f, tapT - in.dt);
  if ((spawnT -= in.dt) <= 0.0f) { addLantern(-1); spawnT = (nowT < 10.0f ? 1.35f : 0.95f) * (0.75f + 0.5f * gRand()); }   // v1.26: an uneven sky

  float slow = misses >= 2 ? max(0.62f, 1.0f - misses * 0.11f) : 1.0f;  // WHY: misses slow the sky down
  float hitW = 60.0f + min(24, misses * 8);                               // 120..168 px wide catch zone
  for (auto &l : lan) {
    if (!l.on) continue;
    if (l.lit) { l.y -= 42.0f * in.dt; l.x += l.vx * 0.45f * in.dt; if (!gInside(l.x, l.y, -24.0f)) l.on = 0; }
    else {
      l.x += l.vx * slow * in.dt;
      int x0, x1; gSpan(LY[l.lane], 24, x0, x1);
      if ((l.vx > 0.0f && l.x > x1) || (l.vx < 0.0f && l.x < x0)) l.on = 0;
    }
  }
  for (auto &s : sp) {
    if (!s.on) continue;
    s.y -= 295.0f * in.dt;
    for (auto &l : lan) if (l.on && !l.lit && fabsf(s.x - l.x) <= hitW && fabsf(s.y - l.y) <= 36.0f) {
      s.on = 0; l.lit = 1; misses = 0; streak++;
      popVal = l.gold ? 5 : 1 + l.lane; pts += popVal; popX = (int)l.x; popY = (int)l.y; popT = 0.55f; popAt = millis();
      gBlip(l.gold ? 1319 : gPenta(l.lane * 2 + min(streak, 4)), l.gold ? 200 : 130); break;   // WHY: a run of hits climbs the scale
    }
    if (s.on && s.y < 112.0f) { s.on = 0; misses = min(5, misses + 1); streak = 0; }  // soft fade clear of top arrow
  }
}

static void tap(int16_t x, int16_t y) {
  if (y < 95) return;                                                     // WHY 95: a tap on a high lantern counts too
  float sx = x;
  for (auto &l : lan) if (l.on && !l.lit && fabsf(l.x - x) < 40.0f && fabsf(l.y - y) < 40.0f) {   // on a lantern: aim where it will be
    sx = l.x + l.vx * (misses >= 2 ? max(0.62f, 1.0f - misses * 0.11f) : 1.0f) * (386.0f - l.y) / 295.0f; break;
  }
  sx = constrain(sx, 78.0f, 388.0f);
  int slot = 0; float high = 999.0f;
  for (int i = 0; i < NS; i++) { if (!sp[i].on) { slot = i; break; } if (sp[i].y < high) { high = sp[i].y; slot = i; } }
  sp[slot] = {sx, 386.0f, 1};
  tapX = (int)sx; tapT = 0.25f; gBlip(523, 45);
}

static void draw() {
  gBar(86, 390, 294, 6, 0xFEA0, 120);
  for (int k = 0; k < 5; k++) fxStar(113 + k * 60, gGround(113 + k * 60) - 5, 5, 0xFEA0, 180);
  if (tapT > 0.0f) fxRing(tapX, 386, 14 + (int)((0.25f - tapT) * 70.0f), 0xFFF4, 210);
  for (int i = 0; i < NL; i++) if (lan[i].on) {
    int x = (int)lan[i].x, y = (int)(lan[i].y + 3.0f * sinf(millis() / 320.0f + i));
    uint16_t c = gLook() == 1 ? gRainbow(i) : 0xFEA0;                   // look 1: rainbow lanterns
    if (lan[i].lit) fxDisc(x, y, 36, c, 175);                             // WHY only lit ones glow: six big glows held it to 15 fps
    gBar(x - 21, y - 22, 42, 44, lan[i].lit ? c : lan[i].gold ? 0xC380 : 0x7457);
    if (lan[i].lit) { gBall(x, y, 11, 0xFFF4); fxStar(x, y, 10, 0xFFFF, 255); }
    else if (lan[i].gold) { gBar(x - 12, y - 16, 24, 32, 0xFEA0); fxStar(x, y, 8, 0xFFF4, 255); }
    else gBar(x - 12, y - 16, 24, 32, 0x955B);
    gBar(x - 13, y - 26, 26, 5, 0xCE79); gBar(x - 11, y + 22, 22, 5, 0xCE79);
  }
  for (auto &s : sp) if (s.on) {
    for (int k = 3; k >= 1; k--) fxDisc((int)s.x, (int)s.y + k * 13, 7 - k, 0xFEA0, 230 - k * 55);   // a short tail
    fxDisc((int)s.x, (int)s.y, 19, 0xFEA0, 155); gBall((int)s.x, (int)s.y, 8, 0xFFF4);
  }
  if (popT > 0.0f && gLook() == 3) for (int k = 0; k < 10; k++) {         // look 3: a little firework from each one lit
    float a = k * 0.628f, r = 18 + (0.55f - popT) * 150; fxDisc(popX + (int)(r * cosf(a)), popY + (int)(r * sinf(a)), 4, gRainbow(k), (int)(popT * 460));
  }
  if (popT > 0.0f) fxRing(popX, popY, 20 + (int)((0.55f - popT) * 60.0f), 0xFFF4, 210);
  gPop(popX, popY, popVal, millis() - popAt, streak >= 3 ? 0xFEA0 : 0xFFF4);   // three running: the sparkles turn gold
}

static int score() { return pts; }
extern const GameDef GAME_SKY;
const GameDef GAME_SKY = {"sky", 35, 0x1087, 0xDF3D, begin, step, draw, tap, score, nullptr};
