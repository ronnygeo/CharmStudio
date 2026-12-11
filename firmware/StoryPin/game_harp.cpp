// REF: CONTRACTS §2aa — Snow Chimes.
// WHY: Missed flakes play softly anyway so the carol never breaks; wide ms windows forgive eager hands.
#include "games.h"
#include "tapfx.h"

struct Flake { float hitT, dur; uint8_t on, lane, note, gold; };   // note: played when it lands; gold (v1.26): +2
static const int LX[3] = {106, 233, 360}, TOP = 124, PY = 330, PR = 56, NF = 6;
static const uint16_t COL[3] = {0xF2CB, 0xFEA0, 0x5D9F};
// The tune of the day: 0 as it was, then three more of our own (C major, so any note fits the chimes).
static const int TUNES[4][16] = {{523, 659, 784, 659, 698, 659, 587, 523, 659, 784, 880, 784, 698, 587, 659, 523},
  {659, 784, 880, 784, 659, 587, 523, 587, 659, 659, 587, 587, 523, 587, 659, 523},
  {523, 587, 659, 784, 880, 784, 659, 587, 523, 659, 784, 1047, 880, 784, 659, 523},
  {659, 523, 587, 659, 784, 659, 587, 523, 440, 523, 587, 659, 587, 523, 494, 523}};
#define TUNE TUNES[gLook()]
static const int PLUCK[3] = {523, 659, 784};
static Flake fl[NF];
static float nowT, nextAt, lastHitT, litT[3], verseT;
static int pts, noteIdx, misses, litMode[3], popK, popN; static uint32_t popAt;

static void pad(int i, int mode) {
  if (mode > 0) fxDisc(LX[i], PY, PR + (mode == 2 ? 22 : 12), COL[i], 210);
  gBall(LX[i], PY, PR, mode > 0 ? 0xFFFF : 0x2124);
  gBall(LX[i], PY, PR - 5, COL[i]);
  if (!mode) fxDisc(LX[i], PY, PR - 6, 0x0000, 95);
  for (int b = 0; b <= i; b++) gBar(LX[i] - 18, PY + (2 * b - i) * 9 - 3, 36, 6, 0xFFFF);   // 1..3 bars
}
static void resting(int) {
  for (int i = 0; i < 3; i++) { gBar(LX[i] - 2, TOP, 4, PY - TOP, 0x6B8D, 130); pad(i, 0); }
}

// WHY by pitch: low notes left, high right, so small hands feel the tune rise and fall.
static void spawnFlake() {
  int hz = TUNE[noteIdx & 15], lane = hz <= 587 ? 0 : hz <= 698 ? 1 : 2;
  float dur = (nowT < 10.0f ? 2.0f : max(1.45f, 2.0f - (nowT - 10.0f) * 0.022f)) + (misses >= 2 ? 0.32f : 0.0f);
  float gap = (nowT < 10.0f ? 1.05f : max(0.72f, 1.05f - (nowT - 10.0f) * 0.014f)) + (misses >= 2 ? 0.18f : 0.0f);
  for (auto &f : fl) if (!f.on) {
    float hit = max(nowT + dur, lastHitT + gap);
    f = {hit, hit - nowT, 1, (uint8_t)lane, (uint8_t)(noteIdx++ & 15), (uint8_t)gLucky(0.1f)}; lastHitT = hit; nextAt = nowT + gap; return;
  }
}

static void begin() {
  memset(fl, 0, sizeof fl);
  nowT = verseT = 0.0f; pts = noteIdx = misses = popN = 0; popK = 1; popAt = 0; lastHitT = 1.0f;
  for (int i = 0; i < 3; i++) { litT[i] = 0.0f; litMode[i] = 0; }
  spawnFlake();
  gStill(resting, 0, true);
}

static void play(const Flake &f, int ms) { gBlip(TUNE[f.note], ms); if (f.note == 15) verseT = 1.0f; }   // the verse's last note: the strings shimmer
static void step(const GameIn &in) {
  nowT = in.ms / 1000.0f;
  if (verseT > 0.0f) verseT = max(0.0f, verseT - in.dt);
  for (int i = 0; i < 3; i++) if (litT[i] > 0.0f) litT[i] = max(0.0f, litT[i] - in.dt);
  if (nowT >= nextAt) spawnFlake();
  float helpW = misses >= 2 ? 0.04f : 0.0f;
  for (auto &f : fl) if (f.on && nowT > f.hitT + 0.35f + helpW) {
    f.on = 0; misses = min(4, misses + 1);
    litMode[f.lane] = 1; litT[f.lane] = 0.2f;
    play(f, 60);                                                          // soft auto-play keeps the tune flowing
  }
}

static void tap(int16_t x, int16_t y) {
  if (y < 110 || y > 415) return;                                        // WHY 110: a tap on the falling flake counts
  int k = -1;
  for (int i = 0; i < 3; i++) if (fabsf(LX[i] - x) <= 63.0f) k = i;
  if (k < 0) return;
  Flake *best = nullptr;
  for (auto &f : fl) if (f.on && f.lane == k && (!best || f.hitT < best->hitT)) best = &f;
  float helpW = misses >= 2 ? 0.04f : 0.0f, err = best ? fabsf(nowT - best->hitT) : 9.0f;
  if (best && err <= 0.35f + helpW) {                                     // +/- 220 ms full (2), +/- 350 ms half (1)
    bool full = err <= 0.22f + helpW;
    best->on = 0; pts += (full ? 2 : 1) + (best->gold ? 2 : 0); misses = max(0, misses - 1);
    litMode[k] = full ? 2 : 1; litT[k] = 0.3f;
    play(*best, full ? 210 : 145); popK = k; popN = full ? 2 : 1; popAt = millis();
  } else { litMode[k] = 1; litT[k] = 0.16f; gBlip(PLUCK[k], 45); }   // a pluck on its own: no flake, no harm
}

static void draw() {
  if (verseT > 0.0f) for (int i = 0; i < 3; i++) for (int k = 0; k < 4; k++)
    fxStar(LX[i], TOP + 20 + ((k * 50 + (int)((1.0f - verseT) * 200)) % 150), 6, 0xFEA0, (int)(verseT * 255));
  for (int i = 0; i < 3; i++) if (litT[i] > 0.0f) {
    pad(i, litMode[i]);
    if (litMode[i] == 2) fxStar(LX[i], PY - 26, 12, 0xFFF4, 255);
  }
  for (auto &f : fl) if (f.on) {
    int x = LX[f.lane], y = (int)(PY - (f.hitT - nowT) / f.dur * (PY - TOP));
    if (fabsf(f.hitT - nowT) <= 0.35f) fxRing(x, PY, PR + 5, 0xFFF4, 185);
    fxDisc(x, y, f.gold ? 28 : 22, f.gold ? 0xFEA0 : gLook() ? gRainbow(gLook() * 2 + f.lane) : 0x97FF, f.gold ? 170 : 130);   // a new glow with each new tune
    gBar(x - 14, y - 2, 28, 4, 0xFFFF); gBar(x - 2, y - 14, 4, 28, 0xFFFF);
    fxStar(x, y, 13, 0xFFF4, 255); gBall(x, y, 5, 0xFFFF);
  }
  gPop(LX[popK], PY - 64, popN, millis() - popAt, popN == 2 ? 0xFEA0 : 0xFFF4);
}

static int score() { return pts; }
extern const GameDef GAME_HARP;
const GameDef GAME_HARP = {"harp", 35, 0x08C8, 0xDF3D, begin, step, draw, tap, score, nullptr};
