// REF: CONTRACTS §2aa — Snow Puff: aim the wand with a finger and it sends warm sparks; a spark turns a snow cloud
// into two smaller ones, then smaller, then a flurry of snowflakes. Score: 1, 2, 3 for big, middle, small.
// WHY a twilight sky and lumpy clouds: white wisps on black read as ghosts. The wand has nothing that can hit it.
#include "games.h"
#include "tapfx.h"

struct Cloud { float x, y, vx, vy; uint8_t size, bow; };       // size 3 big, 2, 1; 0: none. bow: look 2's rainbow cloud
struct Flake { float x, y, vy; uint16_t age; uint8_t on, col; };   // col: 0 white, 1 pink, 2+ rainbow
struct Spark { float x, y, vx, vy; uint8_t on; };
static const int N = 8, F = 40, S = 12, RAD[4] = {0, 20, 30, 42}, WX = 233, WY = 404;
static Cloud cl[N]; static Flake fl[F]; static Spark sp[S];
static int points, popN, popX, popY; static float aimX, aimY, fireIn, idle; static bool aiming; static uint32_t popAt, shotAt;   // idle: s since a hit

static int live() { int n = 0; for (auto &c : cl) if (c.size) n++; return n; }
static void add(float x, float y, float vx, float vy, int size, int bow = 0) { for (auto &c : cl) if (!c.size) { c = {x, y, vx, vy, (uint8_t)size, (uint8_t)bow}; return; } }
static void flurry(float x, float y, int n, int col) { for (auto &f : fl) { if (!n) break; if (f.on) continue; f = {x + (gRand() - 0.5f) * 44, y + (gRand() - 0.5f) * 22, 40 + gRand() * 50, 0, 1, (uint8_t)(col > 1 ? 2 + n % 6 : col)}; n--; } }
static void fresh() { float a = gRand() * 6.283f; add(233 + (gRand() - 0.5f) * 170, 190 + (gRand() - 0.5f) * 70, cosf(a) * 32, sinf(a) * 24, 3, gLook() == 2 && gRand() < 0.4f); }
static void begin() { memset(cl, 0, sizeof cl); memset(fl, 0, sizeof fl); memset(sp, 0, sizeof sp); points = popN = 0; popAt = shotAt = 0; aiming = false; fireIn = idle = 0; aimX = 0; aimY = -1; fresh(); fresh(); }
static void hit(int k) {
  Cloud c = cl[k]; cl[k].size = 0; popN = 4 - c.size + (c.bow ? 2 : 0); points += popN; popX = (int)c.x; popY = (int)c.y; popAt = millis(); idle = 0;
  flurry(c.x, c.y, c.size == 1 ? 10 : 5, c.bow ? 2 : gLook() == 1);
  gBlip(c.size == 3 ? 587 : c.size == 2 ? 784 : 1047, 90);
  if (c.size > 1) { float a = gRand() * 3.1416f, s = 34 + gRand() * 16; add(c.x + cosf(a) * 16, c.y, cosf(a) * s, sinf(a) * s * 0.5f, c.size - 1, c.bow); add(c.x - cosf(a) * 16, c.y, -cosf(a) * s, -sinf(a) * s * 0.5f, c.size - 1, c.bow); }
}
static void step(const GameIn &in) {
  aiming = in.down && in.y <= WY + 20;              // WHY: a finger on the wand itself aims too
  if (in.down && in.y > 900) { aiming = false; for (auto &c : cl) if (c.size) { aimX = c.x - WX; aimY = c.y - WY; aiming = true; break; } }   // tests: at the first cloud
  else if (aiming) { aimX = in.x - WX; aimY = min((float)(in.y - WY), -30.0f); }   // GOT: never level or down: no zero-length aim
  fireIn -= in.dt;
  if (aiming && fireIn <= 0) {                     // look 3: three sparks at once, in a little fan
    float n = hypotf(aimX, aimY), a0 = atan2f(aimY / n, aimX / n); int shots = gLook() == 3 ? 3 : 1;
    for (int j = 0; j < shots; j++) for (auto &s : sp) if (!s.on) { float a = a0 + (j - (shots - 1) / 2.0f) * 0.22f; s = {WX + aimX / n * 32, WY + 8 + aimY / n * 32, cosf(a) * 430, sinf(a) * 430, 1}; break; }
    fireIn = 0.3f; shotAt = millis(); gBlip(1319, 25);
  }
  for (auto &s : sp) {
    if (!s.on) continue;
    s.x += s.vx * in.dt; s.y += s.vy * in.dt;
    if (!gInside(s.x, s.y, 2)) { s.on = 0; continue; }
    for (int k = 0; k < N; k++) if (cl[k].size && hypotf(cl[k].x - s.x, cl[k].y - s.y) <= RAD[cl[k].size] + 8) { s.on = 0; hit(k); break; }
  }
  idle += in.dt;
  float slow = idle > 4.0f ? 0.6f : 1.0f;            // WHY: four seconds with no pop, the clouds drift slower
  for (auto &c : cl) {
    if (!c.size) continue;
    c.x += c.vx * slow * in.dt; c.y += c.vy * slow * in.dt;
    float dx = c.x - 233, dy = c.y - 233, lim = 233 - RAD[c.size] - 8, d = sqrtf(dx * dx + dy * dy);
    if (d > lim && dx * c.vx + dy * c.vy > 0) { float nx = dx / d, ny = dy / d, dot = c.vx * nx + c.vy * ny; c.vx -= 2 * dot * nx; c.vy -= 2 * dot * ny; }   // off the round edge
    if (c.y < RAD[c.size] + 96 && c.vy < 0) c.vy = -c.vy;      // below the score
    if (c.y > 312 - RAD[c.size] / 2 && c.vy > 0) c.vy = -c.vy;  // and well above the wand
  }
  if (live() < 2) fresh();
  for (auto &f : fl) if (f.on) { f.y += f.vy * in.dt; f.x += sinf(f.age / 140.0f) * 18 * in.dt; if ((f.age += (uint16_t)(in.dt * 1000)) > 1300) f.on = 0; }
}
static void draw() {
  for (auto &f : fl) if (f.on) fxStar((int)f.x, (int)f.y, f.col > 1 ? 6 : 4, f.col > 1 ? gRainbow(f.col) : f.col ? 0xFDB8 : 0xFFFF, 255 - f.age * 255 / 1300);
  for (auto &c : cl) {
    if (!c.size) continue;
    int r = RAD[c.size], x = (int)c.x, y = (int)c.y;
    static const uint16_t SHADE[2][4] = {{0xB5B9, 0xD6DC, 0xEF7D, 0xFFFF}, {0xC475, 0xEDB8, 0xFE9A, 0xFF7D}};   // look 1: pink morning clouds
    const uint16_t *k = SHADE[gLook() == 1];
    if (c.bow) for (int b = 0; b < 12; b++) fxRing(x, y + r / 4, r + 14 - b, gRainbow(b / 2), 230);              // a rainbow round it
    gBar(x - r, y + r / 3, 2 * r, r / 2, k[0]);                                                                   // a flat base: a cloud, not a wisp
    gBall(x - r * 5 / 9, y + r / 6, r * 6 / 10, k[1]); gBall(x + r * 5 / 9, y + r / 6, r * 6 / 10, k[1]);
    gBall(x, y, r * 7 / 10, k[2]); gBall(x - r / 6, y - r / 3, r * 6 / 10, k[3]);
    if (c.size == 1) fxStar(x + 8, y - 10, 6, 0xFEA0, 140 + (int)(100 * sinf(millis() / 160.0f + x)));   // the small ones twinkle: worth most
  }
  if (aiming) { float n = hypotf(aimX, aimY); for (int k = 2; k < 9; k++) gBall(WX + (int)(aimX / n * k * 22), WY - 20 + (int)(aimY / n * k * 22), 2, 0xFEA0); }   // where it is pointing
  for (auto &s : sp) if (s.on) { fxDisc((int)s.x, (int)s.y, 14, 0xFEA0, 170); gBall((int)s.x, (int)s.y, 5, 0xFFF4); }
  float n = hypotf(aimX, aimY), ux = aimX / n, uy = aimY / n;   // the wand leans the way it points, from its foot
  for (int k = 0; k <= 6; k++) gBall(WX + (int)(ux * k * 4), WY + 8 + (int)(uy * k * 4), 4, 0x8B26);
  int tx = WX + (int)(ux * 32), ty = WY + 8 + (int)(uy * 32), flare = millis() - shotAt < 100 ? 8 : 0;
  fxDisc(tx, ty, 18 + flare, 0xFEA0, 190); fxStar(tx, ty, 9 + flare, 0xFFF4, 255);
  gPop(popX, popY, popN, millis() - popAt, popN > 1 ? 0xFEA0 : 0xFFFF);
}
static int score() { return points; }
extern const GameDef GAME_PUFF;
const GameDef GAME_PUFF = {"puff", 35, 0x220F, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
