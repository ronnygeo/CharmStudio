// REF: CONTRACTS §2aa (v1.24) — Peek-a-Puff: four big hiding spots; a friend peeks out
// of one (now and then two); tap it to say peek-a-boo. 1, 2 for a quick tap, 3 for the elf's rare gold peek.
// An empty spot just rustles. Peeks grow shorter on a streak and longer, with a gold halo, after two missed.
#include "games.h"
#include "tapfx.h"

static const int SX[4] = {163, 303, 163, 303}, SY[4] = {210, 210, 338, 338}, SR = 58;
struct Spot { uint32_t upAt, until, caughtAt, rustleAt, hideAt; uint8_t up, gold, caught, wasGold; };
struct Pop { int x, y, n; uint32_t at; };
static Spot sp[4]; static Pop pops[2];
static float dur; static int points, streak, misses; static uint32_t nextAt, roundMs, chimeAt;
static void spotDraw(int k, int L);

static void peek(int k, bool gold) {
  uint32_t now = millis();
  sp[k].up = 1; sp[k].gold = gold; sp[k].caught = 0; sp[k].upAt = now; sp[k].until = now + (uint32_t)(dur * 1000);
  gBlip(gold ? 1175 : 880, 60);                     // the giggle: two soft notes
  chimeAt = now + 90;
}
static int freeSpot() { int k = (int)(gRand() * 4) % 4; for (int i = 0; i < 4; i++, k = (k + 1) % 4) if (!sp[k].up && millis() - sp[k].caughtAt > 500) return k; return -1; }
static void paintSpots(int L) { for (int k = 0; k < 4; k++) spotDraw(k, L); }
// WHY in the backdrop (2026-11-30): four spots redrawn every frame cost ~50,000 blended pixels; now only
// a spot with a friend in it is drawn again, over the friend, so the friend still rises from behind it.
static void begin() { memset(sp, 0, sizeof sp); memset(pops, 0, sizeof pops); roundMs = 0; dur = 2.2f; points = streak = misses = 0; chimeAt = 0; nextAt = millis() + 600; gStill(paintSpots, gLook(), false); }
static void step(const GameIn &in) {
  uint32_t now = millis(); roundMs = in.ms;
  if (chimeAt && now >= chimeAt) { chimeAt = 0; gBlip(1047, 60); }
  bool any = false;
  for (int k = 0; k < 4; k++) {
    Spot &s = sp[k];
    if (!s.up) continue;
    if (now >= s.until) {                            // it hides again: no loss, the next peeks longer if two were missed
      s.up = 0; s.hideAt = now; s.wasGold = s.gold; streak = 0; misses++;
      if (misses >= 2) dur = 2.4f;
      Serial.printf("StoryPin: [peek] hid spot=%d misses=%d dur=%.2f\n", k, misses, dur);
    } else any = true;
  }
  if (!any && now >= nextAt) {
    int k = freeSpot();
    if (k >= 0) {
      peek(k, gLucky(0.08f));
      if (streak >= 2 && gRand() < 0.2f) { int j = freeSpot(); if (j >= 0) peek(j, false); }   // a duet
    }
    nextAt = now + (uint32_t)((0.45f + gRand() * 0.6f) * 1000) + (uint32_t)(dur * 1000);
  }
  if (!any && nextAt > now + 1200) nextAt = now + 1200;
}
static void tap(int16_t x, int16_t y) {
  int best = -1; long bd = 80L * 80;
  for (int k = 0; k < 4; k++) { long d = (long)(x - SX[k]) * (x - SX[k]) + (long)(y - SY[k]) * (y - SY[k]); if (d < bd) { bd = d; best = k; } }
  if (best < 0) return;
  Spot &s = sp[best];
  if (!s.up) { s.rustleAt = millis(); gBlip(494, 40); return; }   // an empty spot rustles: never a buzz
  uint32_t age = millis() - s.upAt;
  int n = s.gold ? 3 : age < 700 ? 2 : 1;
  s.up = 0; s.caught = 1; s.caughtAt = millis(); s.wasGold = s.gold;
  points += n;
  Pop &pp = pops[0].at <= pops[1].at ? pops[0] : pops[1]; pp = {SX[best], SY[best] - 40, n, millis()};   // a duet: both bursts play
  streak++; misses = 0; dur = max(1.25f, dur - 0.1f);
  gBlip(784, 70); chimeAt = millis() + 90;
  bool now0 = false; for (auto &q : sp) now0 |= q.up; if (!now0) nextAt = min(nextAt, millis() + 500);
  Serial.printf("StoryPin: [peek] caught spot=%d n=%d streak=%d dur=%.2f\n", best, n, streak, dur);
}
// A friend by the day's look: 0 snow bunny, 1 puffling cloud, 2 moon moth, 3 glow fish. Eyes and rosy cheeks on all.
static void friendDraw(int x, int y, int L, bool gold, float wave) {
  uint32_t t = millis();
  if (gold) { fxDisc(x, y, 34, 0xFEA0, 120); gDuoBadge(x, y, true, false, 0, 22, -99, -99, 1); return; }   // the elf
  uint16_t body = L == 1 ? 0xEF7D : L == 2 ? 0xE73C : L == 3 ? 0xFD20 : 0xFFFF;
  if (L == 0) { gBar(x - 14, y - 40, 9, 28, body); gBar(x + 5, y - 40, 9, 28, body); gBar(x - 12, y - 36, 5, 20, 0xFDB8); gBar(x + 7, y - 36, 5, 20, 0xFDB8); }
  if (L == 1) { gBall(x - 16, y + 2, 13, body); gBall(x + 16, y + 2, 13, body); }
  if (L == 2) { int f = (int)(8 * fabsf(sinf(t / 120.0f + wave))); gBall(x - 22, y - 4 - f / 2, 15 - f / 3, 0xCD1F); gBall(x + 22, y - 4 - f / 2, 15 - f / 3, 0xCD1F); }
  if (L == 3) { for (int d = 0; d < 10; d++) fxBlend(x + 22 + d, y, body, 255); gBall(x + 30, y, 9, body); }
  gBall(x, y, 22, body);
  gBall(x - 8, y - 4, 4, 0x2124); gBall(x + 8, y - 4, 4, 0x2124);
  fxDisc(x - 6, y - 6, 1, 0xFFFF, 255); fxDisc(x + 10, y - 6, 1, 0xFFFF, 255);
  fxDisc(x - 14, y + 6, 5, 0xFB2C, 150); fxDisc(x + 14, y + 6, 5, 0xFB2C, 150);
  if (wave > 0) fxStar(x + 30, y - 24, 5 + (int)(3 * sinf(t / 90.0f)), 0xFEA0, 230);
}
static void spotDraw(int k, int L) {
  int x = SX[k], y = SY[k];
  if (L == 3) { gBall(x, y + 22, SR, 0x2B5A); gBall(x, y + 22, SR - 12, 0x5D7F); fxStar(x - 20, y + 10, 5, 0xFFFF, 200); return; }   // an icy pool
  uint16_t c = L == 0 ? 0xBE9D : L == 1 ? 0xCE9F : 0x2C66;   // WHY pale blue snow: a white bunny on white snow vanished
  gBall(x - 30, y + 18, 32, c); gBall(x + 30, y + 18, 32, c); gBall(x, y + 4, 38, c);   // a drift, a cloud or a bush
  if (L == 2) for (int j = 0; j < 4; j++) fxStar(x - 30 + j * 20, y + (j & 1 ? -6 : 14), 4, 0xFFF4, 220);
}
static float ease(float u) { u = constrain(u, 0.0f, 1.0f); return u * u * (3 - 2 * u); }
static void draw() {
  uint32_t t = millis(); int L = gLook();
  float fin = roundMs > 33500 ? ease((roundMs - 33500) / 350.0f) : 0;   // the round's end: everyone rises and waves
  for (int k = 0; k < 4; k++) {
    Spot &s = sp[k];
    bool busy = false;
    float up = 0; bool gold = false; float wave = 0;
    if (s.up) { up = ease((t - s.upAt) / 220.0f); gold = s.gold; busy = true; }             // it rises from behind
    else if (s.hideAt && t - s.hideAt < 240) { up = 1 - ease((t - s.hideAt) / 240.0f); gold = s.wasGold; busy = true; }   // it ducks back down
    if (fin > 0) { up = max(up, fin); wave = k + 1; busy = true; }
    if (up > 0) {
      if (s.up && misses >= 2) fxDisc(SX[k], SY[k] - 20, 52, 0xFEA0, 90);   // the gold halo after two missed
      friendDraw(SX[k], SY[k] + 18 - (int)(56 * up), L, gold, wave);   // WHY 56: at 46 the face hid behind the spot
    }
    if (s.caught && t - s.caughtAt < 700) {        // it hops out happily, then drops back in
      float u = (t - s.caughtAt) / 700.0f;
      friendDraw(SX[k], SY[k] - 38 - (int)((k < 2 ? 16 : 36) * sinf(u * 3.1416f)) + (int)(56 * ease((u - 0.6f) / 0.4f)), L, s.wasGold, 1);   // WHY 22 up top: clear of the score
      busy = true;
    }
    if (t - s.rustleAt < 300) {                    // an empty spot rustles: leaves or snow fly off it
      float u = (t - s.rustleAt) / 300.0f;
      for (int j = 0; j < 4; j++) fxStar(SX[k] - 30 + j * 20, SY[k] - 20 - (int)(24 * u) - (j & 1) * 6, 4, 0xFFF4, (int)(230 * (1 - u)));
    }
    if (busy) spotDraw(k, L);
  }
  for (auto &p : pops) gPop(p.x, p.y, p.n, t - p.at, p.n >= 2 ? 0xFEA0 : 0xFFFF);
}
static int score() { return points; }
void peekDemo(float t) {                           // a bunny peeks; a finger taps it; it hops
  for (int k = 0; k < 4; k++) { gBall(SX[k], SY[k] + 10, SR - 10, 0xBE9D); }
  if (t < 0.6f) friendDraw(SX[1], SY[1] - (int)(28 * min(1.0f, t * 4)), 0, false, 0);
  else friendDraw(SX[1], SY[1] - 28 - (int)(40 * sinf((t - 0.6f) * 7.8f)), 0, false, 1);
  if (t > 0.35f && t < 0.7f) { fxDisc(SX[1] + 10, SY[1] - 10, 36, 0xFFFF, 80); gBall(SX[1] + 10, SY[1] - 10, 14, 0xFFF4); fxRing(SX[1] + 10, SY[1] - 10, 24, 0xFFFF, 230); }
}
extern const GameDef GAME_PEEK;
const GameDef GAME_PEEK = {"peek", 35, 0x298F, 0x2C66, begin, step, draw, tap, score, nullptr, nullptr, nullptr};
