// REF: CONTRACTS §2aa — Winter Pairs.
// WHY: Card backs live in gStill so only open cards redraw; two slips add a gentle firefly hint.
#include "games.h"
#include "tapfx.h"

static const int CX[6] = {105, 233, 361, 105, 233, 361}, CY[6] = {192, 192, 192, 316, 316, 316}, CR = 55;
static uint8_t pic[6], st[6];
static int firstK, secK, pts, setGot, slips, pingK;
static float nowT, waitT, dealT, pingT;
// REF: CONTRACTS §2aa (v1.21) — Elf Pairs: the child and the elf take turns over two boards; a pair earns another go.
// The elf knows only cards it has seen turned, and recalls one right with `acc`, drawn per game from 0.60-0.75.
static bool vs, pass; static int turn, pipPts, boards, popA, popB; static float acc, pipT, endT; static uint8_t seen[6]; static uint32_t popAt;

static void deal(bool easy) {
  uint8_t pool[6] = {0, 1, 2, 3, 4, 5};
  for (int i = 5; i > 0; i--) { int j = (int)(gRand() * (i + 0.99f)); uint8_t t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  // The pictures of the day: 0 the first six, 1 six new ones, 2 and 3 a mix of both.
  static const uint8_t SETS[4][6] = {{0, 1, 2, 3, 4, 5}, {6, 7, 8, 9, 10, 11}, {0, 7, 2, 9, 4, 11}, {6, 1, 8, 3, 10, 5}};
  for (int i = 0; i < 3; i++) pic[i] = pic[i + 3] = SETS[gLook()][pool[i]];   // easy start: pairs sit in columns
  int swaps = easy && !vs ? 1 : 5;
  for (int i = swaps; i > 0; i--) { int j = (int)(gRand() * (i + 0.99f)); uint8_t t = pic[i]; pic[i] = pic[j]; pic[j] = t; }
  memset(st, 0, sizeof st); memset(seen, 0, sizeof seen); firstK = secK = -1; setGot = 0; waitT = dealT = 0.0f;
}

static void backs(int) {
  for (int i = 0; i < 6; i++) {
    gBall(CX[i], CY[i], CR, 0x4A6D); gBall(CX[i], CY[i], CR - 4, 0x2949);
    fxRing(CX[i], CY[i], CR - 12, 0x955B, 160); fxStar(CX[i], CY[i], 10, 0xFEA0, 200);
  }
}

static void begin() {
  vs = false; nowT = pingT = 0.0f; pts = slips = 0; pingK = -1; popAt = 0; popA = popB = 0;
  deal(true);
  gStill(backs, 0, true);
}
static void beginVs() {
  vs = true; pass = false; nowT = pingT = endT = 0.0f; pts = slips = pipPts = boards = 0; pingK = -1; popAt = 0; popA = popB = 0;
  acc = 0.60f + gRand() * 0.15f; turn = gRand() < 0.5f ? 1 : 0; pipT = 1.4f;   // who goes first: a coin
  deal(false);
  gStill(backs, 0, true);
  Serial.printf("StoryPin: [pairs] vs acc=%.2f first=%s\n", acc, turn ? "elf" : "player");
}
// A card turned, by either of them: a pair stays up and earns another go; a miss closes after 1 s and passes the turn.
static void flip(int k) {
  st[k] = 1; seen[k] = 1;
  if (firstK < 0) { firstK = k; gBlip(587, 70); return; }
  secK = k;
  if (pic[firstK] == pic[k]) {
    popA = firstK; popB = k; popAt = millis();
    st[firstK] = st[k] = 2; firstK = secK = -1; if (vs && turn) pipPts++; else pts++; slips = 0; gBlip(vs && turn ? 740 : gPenta(4 + setGot), 150);
    if (++setGot == 3) { if (vs && ++boards >= 2) endT = nowT + 1.4f; else dealT = 0.9f; }
    pipT = 1.0f;
  } else { waitT = 1.0f; if (!(vs && turn)) slips++; pass = vs; gBlip(440, 110); }   // WHY 440: warm and low, not a "yes" note
}
static int any(bool unseenOnly, int not1, int not2) {    // a random face-down card, not these two
  int c[6], n = 0;
  for (int i = 0; i < 6; i++) if (!st[i] && i != not1 && i != not2 && (!unseenOnly || !seen[i])) c[n++] = i;
  return n ? c[min(n - 1, (int)(gRand() * n))] : -1;
}
static int pipPick() {
  // WHY: when ahead, the elf forgets more; behind, a little less. Games stay close and its wins stay rare.
  float a = pipPts > pts ? 0.40f : pts > pipPts + 1 ? min(0.85f, acc + 0.10f) : acc;
  if (firstK < 0) {                                // a pair it has seen both of, if it recalls it
    if (gRand() < a) for (int i = 0; i < 6; i++) for (int j = i + 1; j < 6; j++) if (!st[i] && !st[j] && seen[i] && seen[j] && pic[i] == pic[j]) return i;
    int k = any(true, -1, -1); return k >= 0 ? k : any(false, -1, -1);
  }
  int twin = -1;
  for (int i = 0; i < 6; i++) if (!st[i] && seen[i] && pic[i] == pic[firstK]) twin = i;
  if (twin >= 0 && gRand() < a) return twin;       // it remembers where the twin is
  int k = any(true, firstK, twin); return k >= 0 ? k : any(false, firstK, twin);
}

static void step(const GameIn &in) {
  nowT = in.ms / 1000.0f;
  if (pingT > 0.0f) pingT = max(0.0f, pingT - in.dt);
  if (waitT > 0.0f && (waitT -= in.dt) <= 0.0f) {
    st[firstK] = st[secK] = 0; firstK = secK = -1; waitT = 0.0f;
    if (pass) { pass = false; turn ^= 1; pipT = 1.1f; slips = 0; gBlip(turn ? 523 : 784, 60); }
  }
  if (vs && turn && !waitT && !dealT && !endT && (pipT -= in.dt) <= 0.0f) {   // the elf's go: a card every 0.9 s
    int k = pipPick();
    if (k >= 0) { pingK = k; pingT = 0.4f; flip(k); }
    pipT = 0.9f;
  }
  if (dealT > 0.0f && (dealT -= in.dt) <= 0.0f) { deal(nowT < 10.0f); gBlip(784, 90); }
}

static void tap(int16_t x, int16_t y) {
  int k = -1; float best = 1e9f;
  for (int i = 0; i < 6; i++) { float d = hypotf(CX[i] - x, CY[i] - y); if (d < best) { best = d; k = i; } }
  if (best > CR + 13) return;
  pingK = k; pingT = 0.2f;
  if (waitT > 0.0f || dealT > 0.0f || endT > 0.0f || st[k] || (vs && turn)) { gBlip(523, 30); return; }  // kind acknowledgement; the elf's go: wait
  flip(k);
}

static void icon(int cx, int cy, int k) {
  if (k == 0) { fxDisc(cx, cy, 26, 0xFEA0, 140); for (int w = -1; w <= 1; w++) { fxStar(cx + w, cy, 19, 0xFEA0, 255); fxStar(cx, cy + w, 19, 0xFEA0, 255); } gBall(cx, cy, 5, 0xFFFF); }
  else if (k == 1) { fxRing(cx, cy - 21, 5, 0xFFF4, 230); gBall(cx, cy - 4, 16, 0xF586); gBar(cx - 22, cy + 3, 44, 12, 0xF586); gBall(cx, cy + 18, 6, 0xFFFF); }
  else if (k == 2) { gBar(cx - 21, cy - 3, 42, 6, 0x67FF); gBar(cx - 3, cy - 21, 6, 42, 0x67FF); fxStar(cx, cy, 17, 0xFFFF, 255); }
  else if (k == 3) { fxRing(cx, cy - 22, 5, 0xFEA0, 220); gBar(cx - 16, cy - 14, 32, 28, 0xFA89); gBall(cx, cy, 8, 0xFFF4); gBar(cx - 12, cy - 18, 24, 5, 0xFEA0); gBar(cx - 12, cy + 14, 24, 5, 0xFEA0); }
  else if (k == 4) { gBall(cx, cy, 22, 0xC4A3); fxRing(cx, cy, 17, 0xE608, 190); gBall(cx, cy, 3, 0xFFF4); gBall(cx - 9, cy - 7, 3, 0xFFF4); gBall(cx + 9, cy + 7, 3, 0xFFF4); }
  else if (k == 5) { gBall(cx - 3, cy, 20, 0xFFE8); gBall(cx + 8, cy - 5, 16, 0x2126); fxStar(cx + 13, cy - 9, 6, 0xFFF4, 240); }
  else if (k == 6) gHeart(cx, cy - 2, 22, 0xF8A6);
  else if (k == 7) { gBall(cx, cy + 10, 16, 0xFFFF); gBall(cx, cy - 13, 11, 0xFFFF); gBall(cx - 4, cy - 15, 2, 0x2124); gBall(cx + 4, cy - 15, 2, 0x2124); gBall(cx, cy - 10, 2, 0xFD20); gBar(cx - 12, cy - 4, 24, 4, 0xF8A6); }   // a snowman with a scarf
  else if (k == 8) { for (int y = 0; y < 38; y++) { int half = 4 + y * 16 / 38; gBar(cx - half, cy - 22 + y, 2 * half, 1, 0x2C4A); } gBar(cx - 4, cy + 16, 8, 8, 0x8B26); fxStar(cx, cy - 24, 7, 0xFEA0, 255); }   // a fir tree
  else if (k == 9) gPresent(cx, cy + 4, 18, 0x3D9F, 0xFEA0);
  else if (k == 10) { gBall(cx + 2, cy - 4, 16, 0xF8A6); gBall(cx - 15, cy, 7, 0xF8A6); gBar(cx - 13, cy + 8, 30, 12, 0xF8A6); gBar(cx - 15, cy + 18, 34, 7, 0xFFFF); }   // a mitten
  else { gBar(cx - 16, cy - 10, 30, 30, 0xFB33); fxRing(cx + 17, cy + 4, 8, 0xFB33, 255); gBar(cx - 13, cy - 8, 24, 4, 0x8B26); for (int j = 0; j < 2; j++) for (int y = 0; y < 12; y++) gBall(cx - 6 + j * 12 + (int)(3 * sinf(y / 2.0f)), cy - 14 - y, 1, 0xFFFF); }   // a mug of cocoa
}

static void draw() {
  for (int i = 0; i < 6; i++) {
    if (st[i]) {
      gBall(CX[i], CY[i], CR, st[i] == 2 ? 0xFEA0 : 0xFFF4); gBall(CX[i], CY[i], CR - 5, 0x2126);
      icon(CX[i], CY[i], pic[i]);
      if (st[i] == 2) { float a = millis() / 250.0f + i; fxStar(CX[i] + (int)(44.0f * cosf(a)), CY[i] + (int)(44.0f * sinf(a)), 7, 0xFFF4, 255); }
    } else if (!(vs && turn) && slips >= 2 && firstK >= 0 && secK < 0 && pic[i] == pic[firstK]) {
      fxStar(CX[i], CY[i] - 20, 8, 0xFFF4, 190);                          // subtle twin hint after misses
    }
  }
  bool pip = vs && turn; uint32_t age = millis() - popAt;   // a pair found: sparkles from both cards, yours gold, the elf's green
  if (popAt) { gPop(CX[popA], CY[popA], 0, age, pip ? 0xBF99 : 0xFEA0); gPop(CX[popB], CY[popB], 0, age, pip ? 0xBF99 : 0xFEA0); }
  if (pingT > 0.0f && pingK >= 0) fxRing(CX[pingK], CY[pingK], CR + 4, vs && turn ? 0x2CCB : 0xFFF4, 200);
  if (vs) { gDuoBadge(120, 102, false, !turn, pts, 15, 160, 88, 5); gDuoBadge(346, 102, true, turn, pipPts, 15, 306, 88, 5); }
}

static int score() { return pts; }
static int rival() { return pipPts; }
static bool over() { return endT > 0.0f && nowT >= endT; }
extern const GameDef GAME_PAIRS, GAME_DUO;
const GameDef GAME_PAIRS = {"pairs", 45, 0x1888, 0xDF3D, begin, step, draw, tap, score, nullptr};
const GameDef GAME_DUO = {"duo", 0, 0x1888, 0xDF3D, beginVs, step, draw, tap, score, over, rival};
