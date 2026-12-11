// REF: CONTRACTS §2n (v1.24) — trace, tilt and choice here; rhythm and blow in findbeat.cpp. Each find is set up
// from the find on show, waits for its voice to end, then calls stageMove(how) once when it is done.
#include "findmore.h"
#include <LittleFS.h>
#include "board.h"
#include "games.h"
#include "magic.h"
#include "sound.h"
#include "stage.h"
#include "tapfx.h"

static const int BAND = 284;
static int R = 70;                                 // how near a finger counts: 36 in the 240 picture, less for close stars
static const uint16_t GOLD = 0xFEA0, WARM = 0xFFF4, LILAC = 0xCD1F;
static char kind = 0;                              // 't'race 'l'ean (tilt) 'r'hythm 'b'low 'c'hoice; 0: none
static const char *howNow = "";
static bool armed = false, done = false, moved = false;
static uint32_t quietAt = 0, armAt = 0, doneAt = 0, lastMs = 0;
static int16_t px[4], py[4]; static int np = 0, misses = 0; static uint8_t lit = 0;   // trace (and choice's spots)
static float ox, oy, vx, vy, bx, by; static int16_t tx, ty, trailX[6], trailY[6]; static int nudges = 0;   // tilt
static int chosen = -1;
static float nfx, nfy, ntx, nty; static uint32_t nudgeAt = 0, trailAt = 0;   // a tap's eased roll; the trail's clock
// WHY by time, not per draw: drawn at 10-15 fps the tail broke into dots 20 px apart
static void tiltTrail(uint32_t now) {
  if (now - trailAt < 25) return;
  trailAt = now;
  for (int k = 5; k > 0; k--) { trailX[k] = trailX[k - 1]; trailY[k] = trailY[k - 1]; }
  trailX[0] = (int16_t)ox; trailY[0] = (int16_t)oy;
}

static int16_t S(int v) { return (int16_t)(v * 466 / 240); }
bool findMoreKind(const char *h) { return h && (!strcmp(h, "trace") || !strcmp(h, "tilt") || !strcmp(h, "rhythm") || !strcmp(h, "blow") || !strcmp(h, "choice")); }
int findChoice() { return chosen; }

void findMoreReset() {
  if (kind == 'b') blowStop();
  kind = 0; armed = done = moved = false; quietAt = doneAt = 0; lit = 0; np = misses = nudges = 0;
}

static void setup(const char *how, int x, int y) {
  JsonObject f = stageFind();
  howNow = how; kind = !strcmp(how, "tilt") ? 'l' : how[0];
  chosen = -1; armed = done = moved = false; quietAt = 0; px[0] = x; py[0] = y;
  if (kind == 't') for (JsonArray p : f["path"].as<JsonArray>()) { if (np < 4) { px[np] = S(p[0] | 120); py[np] = S(p[1] | 70); np++; } }
  if (kind == 't' && np < 2) { px[0] = x; py[0] = y; np = 1; }   // a path too short: one star, a tap finds it
  R = 70;                                          // WHY smaller for close stars: one swipe lit two at once
  for (int i = 0; kind == 't' && i + 1 < np; i++) R = min(R, max(34, (int)(0.6f * hypotf(px[i + 1] - px[i], py[i + 1] - py[i]))));
  if (kind == 'c') { px[0] = x; py[0] = y; px[1] = S(f["x2"] | 180); py[1] = S(f["y2"] | 70); np = 2; }
  if (kind == 'b') blowReset();
  if (kind == 'l') { ox = x; oy = y; vx = vy = 0; nudgeAt = 0; tx = S(f["to"][0] | 120); ty = S(f["to"][1] | 70); for (int k = 0; k < 6; k++) { trailX[k] = x; trailY[k] = y; } }
  if (kind == 'r') beatSetup(f["beats"].as<JsonArray>(), x, y);
  Serial.printf("StoryPin: [find] more how=%s at=%d,%d points=%d\n", how, x, y, np);
}

static void finish() {
  if (done) return;
  done = true; doneAt = millis();
  if (kind == 'b') blowStop();
  Serial.printf("StoryPin: [find] more done how=%s choice=%d\n", howNow, chosen);
}

static int litCount() { int n = 0; for (int i = 0; i < np; i++) n += (lit >> i) & 1; return n; }
static uint32_t litAt[4];
static void light(int i) {
  if ((lit >> i) & 1) return;
  lit |= 1 << i; litAt[i] = millis();
  int n = litCount();
  tapfxStart(TAPFX_BURST, n, px[i], py[i], px[i], py[i]);
  soundBlip(gPenta(n + 1), 150);                   // WHY a climbing note: each star sounds nearer the end
  Serial.printf("StoryPin: [find] trace star=%d lit=%d of %d\n", i, n, np);
  if (n >= np) finish();
}

bool findMoreTap(int16_t x, int16_t y) {
  int wx, wy; const char *how;
  if (!stageWants(wx, wy, how) || !findMoreKind(how)) return false;
  if (!kind) setup(how, wx, wy);
  if (done) return true;
  if (kind == 'c') {                               // WHY any tap picks: both spots are right, the nearer one wins
    long d0 = (long)(x - px[0]) * (x - px[0]) + (long)(y - py[0]) * (y - py[0]), d1 = (long)(x - px[1]) * (x - px[1]) + (long)(y - py[1]) * (y - py[1]);
    chosen = d1 < d0 ? 1 : 0;
    soundBlip(gPenta(chosen ? 5 : 3), 160);
    finish(); return true;
  }
  if (kind == 't') {
    int best = -1; long bd = 4L * R * R;
    for (int i = 0; i < np; i++) { long d = (long)(x - px[i]) * (x - px[i]) + (long)(y - py[i]) * (y - py[i]); if (!((lit >> i) & 1) && d < bd) { bd = d; best = i; } }
    if (best < 0 && ++misses % 2 == 0) for (int i = 0; i < np; i++) if (!((lit >> i) & 1)) { best = i; break; }   // two misses light the next
    if (best >= 0) light(best); else tapfxStart(TAPFX_RIPPLE, 0, x, y);
    return true;
  }
  tapfxStart(TAPFX_RIPPLE, 0, x, y);
  if (kind == 'r') { beatTap(x, y); return true; }
  if (kind == 'b') { blowTap(); return true; }
  // tilt: a tap rolls the light part of the way; the third tap brings it home
  nudges++;
  float f = 1.0f / max(1, 4 - nudges);
  nfx = ox; nfy = oy; ntx = ox + (tx - ox) * f; nty = oy + (ty - oy) * f; nudgeAt = millis() | 1;
  soundBlip(gPenta(nudges + 1), 120);
  Serial.printf("StoryPin: [find] tilt nudge=%d at=%.0f,%.0f\n", nudges, ox, oy);
  return true;
}

static void tiltStep(float dt) {
  float ax, ay;
  if (!magicTilt(ax, ay)) return;
  bx += (ax - bx) * min(1.0f, 0.05f * dt); by += (ay - by) * min(1.0f, 0.05f * dt);   // a lean held 20 s becomes level
  float lx = ax - bx, ly = ay - by;
  if (fabsf(lx) < 0.04f) lx = 0;                   // WHY a dead zone: a hand never holds still
  if (fabsf(ly) < 0.04f) ly = 0;
  vx += lx * 1400 * dt; vy += ly * 1400 * dt;      // 0.15 g (~9°) rolls it ~200 px/s
  float dxT = tx - ox, dyT = ty - oy, d = sqrtf(dxT * dxT + dyT * dyT);
  if (d < 90) { vx += dxT * 5 * dt; vy += dyT * 5 * dt; }   // the target pulls it the last bit
  float k = max(0.0f, 1 - 2.2f * dt); vx *= k; vy *= k;
  float sp = sqrtf(vx * vx + vy * vy); if (sp > 260) { vx *= 260 / sp; vy *= 260 / sp; }
  ox += vx * dt; oy += vy * dt;
  float rx = ox - 233, ry = oy - 233, rr = sqrtf(rx * rx + ry * ry);
  if (rr > 200) {                                  // the round rim: bounce off it softly, slide along it
    float nx = rx / rr, ny = ry / rr, vn = vx * nx + vy * ny;
    ox = 233 + nx * 200; oy = 233 + ny * 200;
    if (vn > 0) { vx -= 1.3f * vn * nx; vy -= 1.3f * vn * ny; }
  }
  if (oy < 30) { oy = 30; vy = fabsf(vy) * 0.3f; }
  if (oy > BAND - 26) { oy = BAND - 26; vy = -fabsf(vy) * 0.3f; }
  static uint32_t logAt = 0;
  if (millis() - logAt > 1000) { logAt = millis(); Serial.printf("StoryPin: [find] tilt lean=%.2f,%.2f at=%.0f,%.0f to=%d,%d\n", lx, ly, ox, oy, tx, ty); }
}

void findMoreLoop() {
  int x, y; const char *how;
  if (!stageWants(x, y, how) || !findMoreKind(how)) { if (kind) findMoreReset(); return; }
  if (!kind || strcmp(how, howNow)) { findMoreReset(); setup(how, x, y); }
  uint32_t now = millis();
  float dt = lastMs ? min(0.1f, (now - lastMs) / 1000.0f) : 0; lastMs = now;   // WHY 0.1: a 10 fps still halved the roll
  // REF: CONTRACTS §2n — done: the find counts once; stageMove reveals (an act) or plays the find (a chapter)
  // WHY a dwell (2026-11-30): the last star, the light landing, the gold spot got no frame before the reveal
  if (done) { if (!moved && now - doneAt >= 380) { moved = true; char h[8]; strlcpy(h, howNow, sizeof h); stageMove(h); } if (kind == 'l') tiltTrail(now); return; }
  if (!armed) {                                    // WHY after the voice: the mic must not hear it, the beat not talk over it
    if (soundBusy() || dark) { quietAt = now; return; }
    if (!quietAt) quietAt = now;
    if (now - quietAt < (kind == 'b' ? 250u : 400u)) return;
    armed = true; armAt = now;
    if (kind == 'l') { float ax, ay; if (magicTilt(ax, ay)) { bx = ax; by = ay; } else { bx = by = 0; } }
    if (kind == 'b') blowStart();
    Serial.printf("StoryPin: [find] more armed how=%s\n", howNow);
  }
  if (kind == 'b' && dark) { blowStop(); armed = false; quietAt = 0; return; }   // the screen off: the mic off, again on wake
  int16_t fx, fy;
  bool finger = touchFinger(fx, fy) && fy < BAND;
  if (kind == 't' && finger) for (int i = 0; i < np; i++) { long d = (long)(fx - px[i]) * (fx - px[i]) + (long)(fy - py[i]) * (fy - py[i]); if (d < (long)R * R) light(i); }
  if (kind == 'l') {
    static bool carried = false;
    if (finger && (carried || (fx - ox) * (fx - ox) + (fy - oy) * (fy - oy) < 95 * 95)) {   // a finger may carry it
      float k = min(1.0f, dt * 14), px0 = ox, py0 = oy;
      ox += (fx - ox) * k; oy += (fy - oy) * k; carried = true;
      if (dt > 0) { vx = (ox - px0) / dt; vy = (oy - py0) / dt; }   // let go: it rolls on a little
    } else if (nudgeAt && now - nudgeAt < 320) {   // a tap's roll, eased over 0.32 s
      float u = (now - nudgeAt) / 320.0f; u = u * u * (3 - 2 * u);
      ox = nfx + (ntx - nfx) * u; oy = nfy + (nty - nfy) * u; vx = vy = 0; carried = false;
    } else { carried = false; tiltStep(dt); }
    tiltTrail(now);
    if ((tx - ox) * (tx - ox) + (ty - oy) * (ty - oy) < 24 * 24) { ox = tx; oy = ty; vx = vy = 0; nudgeAt = 0; tapfxStart(TAPFX_BURST, 4, tx, ty, tx, ty); soundBlip(gPenta(6), 200); finish(); }
  }
  if (kind == 'r' && beatLoop(armAt)) finish();
  if (kind == 'b' && blowLoop()) finish();
}

static float pulse(uint32_t ms, int period) { return 0.5f + 0.5f * sinf(ms * 6.2832f / period); }

void findMoreDraw(uint16_t *fb, int w, int h) {
  if (!kind || h != BAND || w != 466) return;
  fxTarget(fb, w, h);
  uint32_t t = millis();
  bool idle = armed && millis() - lastTouch > 6000 && t - armAt > 6000;   // the hint, like the guide's (§2p)
  if (kind == 't') {
    for (int i = 0; i + 1 < np; i++) {             // dotted lines between the stars; gold once both ends are lit
      bool on = ((lit >> i) & 1) && ((lit >> (i + 1)) & 1);
      float L = sqrtf((float)(px[i + 1] - px[i]) * (px[i + 1] - px[i]) + (float)(py[i + 1] - py[i]) * (py[i + 1] - py[i]));
      int n = max(2, (int)(L / 14));
      for (int k = 1; k < n; k++) fxDisc(px[i] + (px[i + 1] - px[i]) * k / n, py[i] + (py[i + 1] - py[i]) * k / n, on ? 4 : 2, on ? GOLD : WARM, on ? 235 : 110);
    }
    int next = -1; for (int i = 0; i < np; i++) if (!((lit >> i) & 1)) { next = i; break; }
    for (int i = 0; i < np; i++) {
      bool on = (lit >> i) & 1; float p = pulse(t + i * 300, 1100);
      if (on) { uint32_t e = t - litAt[i]; int pop = e < 300 ? (int)(10 * sinf(3.1416f * e / 300)) : 0;   // it swells, then settles
                fxDisc(px[i], py[i], 16 + pop, GOLD, 120); fxStar(px[i], py[i], 16 + pop, WARM, 255); }
      else { fxRing(px[i], py[i], 18 + (int)((i == next ? 10 : 4) * p), GOLD, 150 + (int)(70 * p)); fxStar(px[i], py[i], 10 + (int)(4 * p), WARM, 230); }
    }
    if (idle && np > 1) {                          // a star glides along the path, star to star
      float u = (t % 2400) / 2400.0f * (np - 1); int i = min((int)u, np - 2); float f = u - i;
      fxStar(px[i] + (int)((px[i + 1] - px[i]) * f), py[i] + (int)((py[i + 1] - py[i]) * f), 9, 0xFFFF, 255);
    }
  } else if (kind == 'c') {
    for (int i = 0; i < 2; i++) {                  // the two spots breathe in turn
      float p = ((t / 900) % 2 == (uint32_t)i) ? 0.2f + 0.8f * sinf(3.1416f * (t % 900) / 900.0f) : 0.2f;   // GOT: sin's low half shrank spot 2
      bool pick = chosen == i;
      fxDisc(px[i], py[i], 30, pick ? GOLD : WARM, pick ? 140 : 40 + (int)(50 * p));
      fxRing(px[i], py[i], 34 + (int)(8 * p), pick ? WARM : GOLD, 170 + (int)(70 * p));
      fxStar(px[i], py[i], 10 + (int)(5 * p), 0xFFFF, 240);
    }
  } else if (kind == 'l') {
    float p = pulse(t, 1000);
    fxDisc(tx, ty, 22, WARM, 50 + (int)(40 * p)); fxRing(tx, ty, 26 + (int)(6 * p), GOLD, 200);
    for (int k = 5; k > 0; k--) fxDisc(trailX[k], trailY[k], 12 - k, GOLD, 150 - k * 25);
    fxDisc((int)ox, (int)oy, 26, GOLD, 90); fxDisc((int)ox, (int)oy, 15, WARM, 245); fxStar((int)ox, (int)oy, 8, 0xFFFF, 255);
    if (idle) {                                    // a row of dots from the light toward its home
      for (int k = 1; k <= 4; k++) { float f = k / 5.0f + (t % 900) / 4500.0f; fxDisc((int)(ox + (tx - ox) * f), (int)(oy + (ty - oy) * f), 3, 0xFFFF, 200 - k * 30); }
    }
  } else if (kind == 'r') beatDraw();
  else if (kind == 'b') blowDraw(px[0], py[0]);
}
