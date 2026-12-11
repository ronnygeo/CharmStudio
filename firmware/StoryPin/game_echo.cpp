// REF: CONTRACTS §2aa — Bell Echo: four bells play a little tune; play it back and it grows by one. Score: the
// longest tune played back. WHY no "three slips and out": that is lives and a game over. A wrong bell still rings
// sweetly, the right one shows, the tune plays again slower, and after two slips running it is one note shorter.
#include "games.h"
#include "tapfx.h"

static const int PX[4] = {150, 316, 150, 316}, PY[4] = {180, 180, 322, 322}, PR = 58, MAXLEN = 9;
// The bells of the day: 0 as they were, 1 tiny high ones, 2 big low ones, 3 a new set on a five-note scale.
static const int HZS[4][4] = {{523, 659, 784, 1047}, {1047, 1319, 1568, 2093}, {262, 330, 392, 523}, {523, 587, 659, 880}};
static const uint16_t COLS[4][4] = {{0xF2CB, 0xFEA0, 0x4F0D, 0x5D9F}, {0x97FF, 0xFFF4, 0xB5FF, 0xFDB8}, {0xC8C5, 0xFD20, 0x2C4A, 0x3A5F}, {0xFB33, 0x47E8, 0xFD20, 0xB25F}};
#define HZ HZS[gLook()]
#define COL COLS[gLook()]
enum { E_SHOW, E_TURN, E_GOOD, E_AGAIN };
static uint8_t seq[MAXLEN], st;
static int len, pos, done, slips, lit, pace;
static uint32_t stAt, litAt, nowMs, waitAt;   // waitAt: a tap while the bells play: "listen first"

static void resting(int);
static void go(int s) { st = s; stAt = nowMs; pos = 0; }
static void ring(int k, int ms) { lit = k; litAt = nowMs; gBlip(HZ[k], ms); }
// GOT: the touch merges taps closer than 140 ms, so the same bell is never asked for twice running.
static void begin() { for (int k = 0; k < MAXLEN; k++) do seq[k] = (uint8_t)(gRand() * 3.99f); while (k && seq[k] == seq[k - 1]); len = 2; done = slips = 0; lit = -1; nowMs = waitAt = 0; pace = 560; go(E_SHOW); stAt = 500; gStill(resting, 0, true); }
static void step(const GameIn &in) {
  nowMs = in.ms;
  if (lit >= 0 && nowMs - litAt > 330) lit = -1;
  if (st == E_SHOW && nowMs >= stAt) { if (pos < len) { ring(seq[pos++], 300); stAt = nowMs + pace; } else { st = E_TURN; pos = 0; } }
  else if (st == E_GOOD && nowMs - stAt > 750) { if (len < MAXLEN) len++; pace = 560; slips = 0; go(E_SHOW); stAt = nowMs + 250; }
  else if (st == E_AGAIN && nowMs - stAt > 1500) {   // WHY 1500 and 400: the right bell and the replay's first ran together
    if (slips >= 2 && len > 2) { len--; slips = 0; do seq[len] = (uint8_t)(gRand() * 3.99f); while (seq[len] == seq[len - 1] || (len + 1 < MAXLEN && seq[len] == seq[len + 1])); }   // a fresh note to grow back into
    pace = 700; go(E_SHOW); stAt = nowMs + 400; }
  else if (st == E_AGAIN && nowMs - stAt > 450 && nowMs - stAt < 950 && lit < 0 && nowMs - litAt > 600) ring(seq[pos], 300);   // the one it was, once
}
static void tap(int16_t x, int16_t y) {
  if (st != E_TURN) { waitAt = nowMs | 1; return; }
  int k = -1; float best = 1e9f;
  for (int i = 0; i < 4; i++) { float d = hypotf(PX[i] - x, PY[i] - y); if (d < best) { best = d; k = i; } }
  if (best > PR + 24) return;
  ring(k, 220);
  if (k == seq[pos]) { if (++pos >= len) { done = max(done, len); go(E_GOOD); } }
  else { int was = pos; slips++; st = E_AGAIN; stAt = nowMs; pos = was; }   // not that one: no harm, it shows and plays again
}
static void bell(int i, bool on) {
  if (on) fxDisc(PX[i], PY[i], PR + 22, COL[i], 220);
  gBall(PX[i], PY[i], PR, on ? 0xFFFF : 0x2124); gBall(PX[i], PY[i], PR - 5, COL[i]);
  if (!on) fxDisc(PX[i], PY[i], PR - 6, 0x0000, 100);            // a resting bell is dimmer
  for (int d = 0; d <= i; d++) gBall(PX[i] + (2 * d - i) * 11, PY[i], 5, 0xFFFF);   // one to four dots: told apart without colour
}
static void resting(int) { for (int i = 0; i < 4; i++) bell(i, false); }   // painted once, into the backdrop
static void draw() {
  if (lit >= 0) { bell(lit, true); int age = nowMs - litAt; fxRing(PX[lit], PY[lit], PR + 8 + age / 8, COL[lit], max(0, 220 - age * 2 / 3)); }   // its ring spreading
  if (st == E_TURN) { float p = (millis() % 900) / 900.0f; fxRing(233, 245, 12 + (int)(6 * p), 0xFFF4, 220 - (int)(200 * p)); }   // your turn
  else if (st == E_AGAIN && nowMs - stAt > 950) { int u = (nowMs - stAt - 950) % 550; fxRing(233, 251, 10 + u / 12, 0x97FF, 220 - u * 2 / 5); }   // listen again...
  if (waitAt && nowMs - waitAt < 400 && st != E_TURN) fxDisc(233, 251, 16, 0x97FF, 200 - (int)(nowMs - waitAt) / 2);   // tapped too soon: the middle glows, wait
  if (st == E_TURN) for (int k = 0; k < len; k++) gBall(233 + (2 * k - len + 1) * 4, 282, k < pos ? 3 : 2, k < pos ? 0xFEA0 : 0x6B4D);   // how far along
  if (st == E_GOOD) for (int k = 0; k < 8; k++) { float a = k * 0.785f + (nowMs - stAt) / 180.0f; int r = 30 + (nowMs - stAt) / 12; fxStar(233 + (int)(r * cosf(a)), 251 + (int)(r * sinf(a)), 7, 0xFEA0, max(0, 255 - (int)(nowMs - stAt) / 3)); }   // played back: sparkles fly
}
static int score() { return done; }
extern const GameDef GAME_ECHO;
const GameDef GAME_ECHO = {"echo", 45, 0x1088, 0xDF3D, begin, step, draw, tap, score, nullptr};
