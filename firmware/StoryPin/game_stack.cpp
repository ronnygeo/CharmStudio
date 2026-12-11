// REF: CONTRACTS §2aa — Biscuit Stack: a biscuit glides across on a tray; tap and it drops. On the stack: a point,
// two if it lands dead centre. Six high and the plate is served. A biscuit dropped wide floats back up to the tray.
#include "games.h"
#include "tapfx.h"

static const int TY = 140, BASE = 372, BW = 38, BH = 17, FULL = 6;   // the tray's row, the plate, a biscuit's half-width and height
enum { GLIDE, DROP, BACK, SERVE };
static uint8_t st; static int high, points, wide, chime; static float ph, rate, bx, by; static uint32_t stAt, nowMs, popAt; static bool bullseye;
static int8_t off[FULL]; static bool gold[FULL], goldNow;   // v1.26: now and then a golden biscuit, +2                           // where each one landed, off the middle: the stack shows the aim

static float trayX() { return 233 + 150 * sinf(ph); }
static void begin() { goldNow = gLucky(0.2f); st = GLIDE; high = points = wide = chime = 0; ph = -1.2f; rate = 1.2f; nowMs = popAt = 0; bullseye = false; }
static void step(const GameIn &in) {
  nowMs = in.ms;
  if (st == GLIDE) ph += rate * in.dt;
  else if (st == DROP) {
    by += 520 * in.dt;
    float top = BASE - high * BH - BH;
    if (fabsf(bx - 233) <= BW + 10) { if (by >= top) {
      bullseye = fabsf(bx - 233) <= 13; points += (bullseye ? 2 : 1) + (goldNow ? 2 : 0); gold[high] = goldNow; goldNow = gLucky(0.2f); off[high] = (int8_t)constrain((int)(bx - 233) / 2, -12, 12); high++; wide = 0;
      gBlip(gPenta(high - 1 + (bullseye ? 2 : 0)), bullseye ? 140 : 70); stAt = nowMs; popAt = millis();   // higher stack, higher note
      st = high >= FULL ? SERVE : GLIDE; if (st == SERVE) { points += 3; chime = 0; } } }
    else if (by >= BASE - BH) { st = BACK; gBlip(440, 60);     // wide of the plate: it floats back up, nothing lost
      if (++wide >= 2) rate = max(0.95f, rate * 0.88f); }       // WHY: two wide running, the tray slows a little
  }
  else if (st == BACK) { by -= 420 * in.dt; bx += (trayX() - bx) * min(1.0f, in.dt * 8); if (by <= TY) st = GLIDE; }
  else if (st == SERVE && chime < 3 && nowMs - stAt >= 120u + chime * 220u) { static const int HZ[3] = {784, 1047, 1319}; int c = chime++; gBlip(HZ[c], c == 2 ? 260 : 140); }   // served: a little fanfare
  else if (st == SERVE && nowMs - stAt > 850) { high = 0; rate = min(2.6f, rate * 1.1f); st = GLIDE; }
}
static void tap(int16_t, int16_t) { if (st != GLIDE) return; bx = trayX(); by = TY; st = DROP; gBlip(880, 25); }
// The treat of the day: 0 a biscuit, 1 a pancake with butter, 2 a slice of pink cake, 3 a jam biscuit.
static void biscuit(int x, int y, bool g) {
  if (g) { fxDisc(x, y + 6, BW + 12, 0xFEA0, 110); fxStar(x + BW - 4, y - 4, 7, 0xFFF4, 255); }
  int L = gLook();
  if (L == 1) { gBar(x - BW - 4, y + 2, 2 * BW + 8, BH - 4, 0xB3A6); gBar(x - BW - 2, y + 3, 2 * BW + 4, BH - 8, 0xE4A6); gBar(x - 8, y - 1, 16, 6, 0xFFF0); return; }
  if (L == 2) { gBar(x - BW, y, 2 * BW, BH - 2, 0xFB33); gBar(x - BW, y + 5, 2 * BW, 4, 0xFFFB); for (int k = -2; k <= 2; k++) gBall(x + k * 13, y + 2, 1, gRainbow(k + 3)); return; }
  gBar(x - BW, y, 2 * BW, BH - 2, 0xA3A4); gBar(x - BW + 3, y + 2, 2 * BW - 6, BH - 7, 0xDD8C);
  if (L == 3) { gBar(x - BW + 6, y + 5, 2 * BW - 12, 4, 0xC8C5); gBall(x, y + BH / 2 - 1, 4, 0xF8A6); return; }
  for (int k = -1; k <= 1; k++) gBall(x + k * 16, y + BH / 2 - 1, 2, 0x7A83);
}
static void draw() {
  int slide = st == SERVE ? (int)((nowMs - stAt) * 0.5f) : 0;                    // a full plate slides off to be eaten
  gBar(233 - 58 + slide, BASE, 116, 8, 0xE71C); gBar(233 - 44 + slide, BASE + 6, 88, 5, 0xBDD7);
  uint32_t age = millis() - popAt; int squash = st == GLIDE && age < 120 ? 2 : 0;   // the one just landed settles
  for (int k = 0; k < high; k++) biscuit(233 + off[k] + slide, BASE - (k + 1) * BH + (k == high - 1 ? squash : 0), gold[k]);
  if (st == GLIDE && bullseye && nowMs - stAt < 500) for (int k = 0; k < 6; k++) fxStar(233 + (int)(60 * cosf(k * 1.047f)), BASE - high * BH + (int)(30 * sinf(k * 1.047f)), 6, 0xFFF4, 255);
  if (high) gPop(233 + off[high - 1], BASE - high * BH, bullseye ? 2 : 1, age, bullseye ? 0xFEA0 : 0xFFF4);
  if (st == SERVE) for (int k = 0; k < 5; k++) fxStar(233 + slide + (k - 2) * 30, BASE - FULL * BH - 16 - (int)(8 * sinf(nowMs / 90.0f + k)), 7, 0xFEA0, 255);   // stars over the full plate
  float tx = st == GLIDE ? trayX() : bx;
  gBar((int)trayX() - 46, TY + BH + 2, 92, 5, 0x9DBE); fxStar((int)trayX() - 46, TY + BH + 4, 5, 0xFFF4, 255); fxStar((int)trayX() + 46, TY + BH + 4, 5, 0xFFF4, 255);   // the floating tray
  if (st != SERVE) biscuit((int)tx, st == GLIDE ? TY : (int)by, goldNow);
  bool over = st == GLIDE && fabsf(trayX() - 233) <= 13;                        // right over the middle: the line turns gold
  for (int y = TY + 34; y < BASE - high * BH - 6 && st == GLIDE; y += 14) { if (over) fxDisc(233, y, 2, 0xFEA0, 230); else fxBlend(233, y, 0xFFFF, 90); }   // a faint line over the plate
}
static int score() { return points; }
extern const GameDef GAME_STACK;
const GameDef GAME_STACK = {"stack", 35, 0x1087, 0xDF3D, begin, step, draw, tap, score, nullptr};
