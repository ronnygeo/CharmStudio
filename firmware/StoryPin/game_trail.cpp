// REF: CONTRACTS §2aa — Star Garland.
// WHY: Crossing your tail ties a festive bow instead of ending the game; edges curve gently inward.
#include "games.h"
#include "tapfx.h"

static const int MAXN = 90;
static float rx[MAXN], ry[MAXN], hx, hy, ang, sx[2], sy[2], ax, ay, idleT, bowT, tapT, liftT;
static int len, pts, bowX, bowY, popX, popY; static uint32_t popAt;
static bool wasDown, guiding;

static void placeStar(int i) {
  for (int tries = 0; tries < 24; tries++) {
    float x = 85.0f + gRand() * 296.0f, y = 138.0f + gRand() * 224.0f;   // clear of (233,40) and snow
    if (gInside(x, y, 66.0f) && hypotf(x - hx, y - hy) > 85.0f && hypotf(x - sx[1 - i], y - sy[1 - i]) > 95.0f) {
      sx[i] = x; sy[i] = y; return;
    }
  }
  sx[i] = i ? 318.0f : 148.0f; sy[i] = 240.0f;
}

static void steer(float tx, float ty, float rate, float dt) {
  float dx = tx - hx, dy = ty - hy, d = hypotf(dx, dy);
  if (d < 18.0f) return;                                                  // WHY: holding on the head won't spin it
  float cross = cosf(ang) * (dy / d) - sinf(ang) * (dx / d);
  float dot = cosf(ang) * (dx / d) + sinf(ang) * (dy / d);
  float turn = dot < 0.0f ? (cross < 0.0f ? -1.0f : 1.0f) : cross;
  ang += constrain(turn * 3.4f, -rate * dt, rate * dt);
}

static void begin() {
  hx = ax = 233.0f; hy = ay = 270.0f; ang = -0.5f; len = 12; pts = 0;
  idleT = bowT = tapT = liftT = 0.0f; bowX = bowY = popX = popY = 233; popAt = 0; wasDown = guiding = false;
  for (int k = 0; k < MAXN; k++) { rx[k] = hx - k * 5.0f * cosf(ang); ry[k] = hy - k * 5.0f * sinf(ang); }
  sx[0] = 150.0f; sy[0] = 195.0f; sx[1] = 316.0f; sy[1] = 290.0f;
  placeStar(0); placeStar(1);
}

static void step(const GameIn &in) {
  float t = in.ms / 1000.0f;
  idleT += in.dt;
  if (bowT > 0.0f) bowT = max(0.0f, bowT - in.dt);
  if (tapT > 0.0f) tapT = max(0.0f, tapT - in.dt);
  bool okTouch = in.down && hypotf(in.x - 233.0f, in.y - 40.0f) > 72.0f;
  if (in.down && in.y > 900) { ax = sx[0]; ay = sy[0]; guiding = true; }  // tests: steer to a star
  else if (okTouch) {
    ax = in.x; ay = in.y; guiding = true;
    if (!wasDown) { gBlip(587, 35); tapT = 0.28f; } liftT = 0.0f;
  } else if (guiding && ((liftT += in.dt) > 1.5f || hypotf(hx - ax, hy - ay) < 30.0f)) guiding = false;   // WHY: a tap is a place to go, kept after the lift
  wasDown = okTouch;

  float edgeD = hypotf(hx - 233.0f, hy - 233.0f), backD = hypotf(hx - 233.0f, hy - 40.0f);
  if (edgeD > 176.0f || backD < 92.0f) steer(233.0f, 256.0f, 5.4f, in.dt);   // WHY: rim & top arrow turn gently inward
  else if (guiding) steer(ax, ay, 3.8f, in.dt);

  float ease = t < 10.0f ? 104.0f + t * 4.2f : min(172.0f, 146.0f + (t - 10.0f) * 1.3f);
  float spd = idleT > 4.5f ? ease * 0.84f : ease;
  hx += cosf(ang) * spd * in.dt; hy += sinf(ang) * spd * in.dt;
  if (!gInside(hx, hy, 22.0f)) { float d = hypotf(hx - 233.0f, hy - 233.0f); hx = 233.0f + (hx - 233.0f) / d * 211.0f; hy = 233.0f + (hy - 233.0f) / d * 211.0f; }

  if (hypotf(hx - rx[0], hy - ry[0]) >= 6.5f) {
    for (int k = len - 1; k > 0; k--) { rx[k] = rx[k - 1]; ry[k] = ry[k - 1]; }
    rx[0] = hx; ry[0] = hy;
    for (int k = 16; k < len; k++) if (hypotf(hx - rx[k], hy - ry[k]) < 15.0f) {
      bowX = (int)((hx + rx[k]) * 0.5f); bowY = (int)((hy + ry[k]) * 0.5f); bowT = 1.4f;
      pts += 3; len = 12; gBlip(1047, 150); break;                        // sparkly bow bonus + fresh short ribbon
    }
  }
  float hitR = 62.0f + min(20.0f, max(0.0f, idleT - 4.0f) * 4.0f);        // >= 124 px catch zone, wider if stuck
  for (int i = 0; i < 2; i++) if (hypotf(hx - sx[i], hy - sy[i]) <= hitR) {
    pts++; idleT = 0.0f; gBlip(gPenta(pts % 8), 90); popX = (int)sx[i]; popY = (int)sy[i]; popAt = millis();
    int old = len; len = min(MAXN, len + 7);
    for (int k = old; k < len; k++) { rx[k] = rx[old - 1]; ry[k] = ry[old - 1]; }
    placeStar(i);
  }
}

// The ribbon of the day: 0 gold, 1 rainbow, 2 icy blue to snowflakes, 3 pink to hearts.
static uint16_t ribbon(int k) {
  if (gLook() == 1) return gRainbow(k / 3);
  if (gLook() == 2) return (k & 1) ? 0x97FF : 0xFFFF;
  if (gLook() == 3) return (k & 1) ? 0xFB33 : 0xFDB8;
  return (k & 1) ? 0xFEA0 : 0xF5C4;
}
static void target(int x, int y) {
  if (gLook() == 2) { for (int a = 0; a < 3; a++) { float t = a * 1.047f; for (int r = -16; r <= 16; r++) gBall(x + (int)(r * cosf(t)), y + (int)(r * sinf(t)), 2, 0xFFFF); } fxStar(x, y, 8, 0xCF7F, 255); return; }
  if (gLook() == 3) { gHeart(x, y, 16, 0xF8A6); return; }
  for (int w = -1; w <= 1; w++) { fxStar(x + w, y, 14, 0xFFF4, 255); fxStar(x, y + w, 14, 0xFFF4, 255); }
  gBall(x, y, 5, 0xFFFF);
}
static void draw() {
  if (guiding || tapT > 0.0f) fxRing((int)ax, (int)ay, 20 + (int)((0.28f - tapT) * 28.0f), 0xFFF4, 150);
  for (int i = 0; i < 2; i++) {
    int x = (int)sx[i], y = (int)sy[i], p = (int)(3.0f * sinf(millis() / 220.0f + i * 2.0f));
    fxDisc(x, y, 36 + p, ribbon(1), 95); fxRing(x, y, 56, ribbon(1), idleT > 4.0f ? 110 : 60);
    target(x, y);
  }
  for (int k = len - 1; k >= 0; k--) {
    gBall((int)rx[k], (int)ry[k], k > len - 4 ? 4 : 6, ribbon(k));
    if (k > 2 && k % 6 == 0) fxStar((int)rx[k], (int)ry[k], 7, 0xFFF4, 235);
  }
  fxDisc((int)hx, (int)hy, 18, 0xFFF4, 150); gBall((int)hx, (int)hy, 8, 0xFFF4);
  gPop(popX, popY, 0, millis() - popAt, ribbon(1));
  if (bowT > 0.0f) {
    int a = min(255, (int)(bowT * 220.0f));
    fxDisc(bowX, bowY, 28, 0xFEA0, a / 2);
    fxRing(bowX - 14, bowY, 13, 0xFEA0, a); fxRing(bowX + 14, bowY, 13, 0xFEA0, a);
    gBall(bowX - 9, bowY + 15, 4, 0xFEA0); gBall(bowX + 9, bowY + 15, 4, 0xFEA0);
    fxStar(bowX, bowY, 12, 0xFFF4, a); gBall(bowX, bowY, 5, 0xFFFF);
  }
}

static int score() { return pts; }
extern const GameDef GAME_TRAIL;
const GameDef GAME_TRAIL = {"trail", 35, 0x0886, 0xDF3D, begin, step, draw, nullptr, score, nullptr};
