// REF: CONTRACTS §2aa — the game loop. Each frame: the backdrop, the game's own drawing, the score, then only the
// strips of the screen that changed are sent to it. WHY: a full push takes ~45 ms for the band alone.
// A game has the whole round screen: the words band is not drawn while one runs (caption.cpp asks gameOn).
#include "games.h"
#include "cook_kit.h"   // eFill
#include "board.h"
#include "chores.h"
#include "sound.h"
#include "spv.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"

extern const GameDef GAME_RALLY, GAME_CATCH, GAME_WALL, GAME_PUFF, GAME_ECHO, GAME_STACK, GAME_SLED, GAME_TRAIL, GAME_SKY, GAME_HARP, GAME_PAIRS, GAME_DUO, GAME_BREEZE, GAME_GLOBE, GAME_PEEK, GAME_COOK;
static const GameDef *const ALL[] = {&GAME_RALLY, &GAME_CATCH, &GAME_WALL, &GAME_PUFF, &GAME_ECHO, &GAME_STACK, &GAME_SLED, &GAME_TRAIL, &GAME_SKY, &GAME_HARP, &GAME_PAIRS, &GAME_DUO, &GAME_BREEZE, &GAME_GLOBE, &GAME_PEEK, &GAME_COOK};

enum Phase { OFF, DEMO, READY, PLAY, RESULT };
static uint32_t demoMs = 0;                       // how long this start's demo runs
static Phase phase = OFF;
static const GameDef *G = nullptr;
static int at = -1;                               // the place it was started from
static uint32_t phaseAt = 0, lastAt = 0, best = 0;
static bool newBest = false, first = true;
static uint16_t *bg = nullptr;                    // the backdrop (PSRAM)
// What was drawn over the backdrop, as an x-range per 16-row strip: last frame's (to wipe and re-send) and this one's.
// WHY not compare the whole screen each frame: full screen that cost 20 ms and held the games to 22 frames a second.
static const int NS = (G_H + 15) / 16;
static int16_t wasLo[NS], wasHi[NS], nowLo[NS], nowHi[NS], stillLo[NS], stillHi[NS];
static void none(int16_t *lo, int16_t *hi) { for (int k = 0; k < NS; k++) { lo[k] = G_W; hi[k] = -1; } }
static uint16_t strip[G_W * 16];                  // one changed rectangle on its way to the screen
static int16_t fakeX = -1, fakeY = -1;
static uint32_t rng = 0x1234abcd;

// REF: CONTRACTS §2aa (v1.26) — every round draws its own luck, so no two rounds can score the same top mark.
static float luck = 1;
float gLuck() { return luck; }
bool gLucky(float p) { return gRand() < p * luck; }
float gRand() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xFFFF) / 65535.0f; }
void gBlip(int hz, int ms) { soundBlip(hz, ms); }
static const int PENTA[10] = {523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760};
int gPenta(int k) { return PENTA[constrain(k, 0, 9)]; }
void gPop(int x, int y, int n, uint32_t age, uint16_t c) {
  if (age >= 450) return;
  float u = age / 450.0f; int a = 255 - (int)(u * 230), r = 14 + (int)(u * 44);
  for (int k = 0; k < 6; k++) fxStar(x + (int)(r * cosf(k * 1.047f + 0.5f)), y + (int)(r * sinf(k * 1.047f + 0.5f)), 7, c, a);
  if (n > 0) gNum(x, max(112, y - 34 - (int)(u * 26)), n, 4, 0xFFF4);   // WHY >= 112: clear of the score and the way back
}
void gSpan(int y, int margin, int &x0, int &x1) {
  float h = 233 - y, r = 233 - margin, q = r * r - h * h;
  int half = q > 0 ? (int)sqrtf(q) : 0;
  x0 = 233 - half; x1 = 233 + half;
}
bool gInside(float x, float y, float m) { float dx = x - 233, dy = y - 233, r = 233 - m; return dx * dx + dy * dy <= r * r; }
int gGround(int x) { return G_H - 62 - (int)(10 * sinf(x / 74.0f)); }
void gBall(int cx, int cy, int r, uint16_t c) {
  for (int y = -r; y <= r; y++) for (int x = -r; x <= r; x++) {
    int d2 = x * x + y * y, in = (r - 1) * (r - 1);
    if (d2 <= in) fxBlend(cx + x, cy + y, c, 255); else if (d2 <= r * r) fxBlend(cx + x, cy + y, c, 120);
  }
}
void gBar(int x, int y, int w, int h, uint16_t c, int a) {
  int r = min(w, h) / 2;
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
    int dx = i < r ? r - i : i >= w - r ? i - (w - r - 1) : 0, dy = j < r ? r - j : j >= h - r ? j - (h - r - 1) : 0;
    if (dx * dx + dy * dy <= r * r) fxBlend(x + i, y + j, c, a);
  }
}
static const uint16_t DIGIT[10] = {075557, 026222, 071747, 071717, 055711, 074717, 074757, 071111, 075757, 075717};   // 3 x 5 dots, octal rows
void gNum(int cx, int y, int n, int s, uint16_t c) {
  char t[8]; int len = snprintf(t, sizeof t, "%d", max(n, 0)), x = cx - (len * 4 - 1) * s / 2;
  for (int k = 0; k < len; k++, x += 4 * s) for (int r = 0; r < 5; r++) for (int b = 0; b < 3; b++)
    if (DIGIT[t[k] - '0'] >> ((4 - r) * 3 + (2 - b)) & 1) for (int j = 0; j < s; j++) for (int i = 0; i < s; i++) fxBlend(x + b * s + i, y + r * s + j, c, 255);
}

bool gameKnown(const char *id) { for (auto g : ALL) if (id && !strcmp(g->id, id)) return true; return false; }
bool gameOn() { return phase != OFF; }
int gamePlace() { return at; }
void gameFake(int16_t x, int16_t y) { fakeX = x; fakeY = y; }

// The backdrop: a winter night, the same hill in every game, drawn once a round.
static void backdrop() {
  fxTarget(bg, G_W, G_H);
  int r0 = (G->sky >> 11) & 31, g0 = (G->sky >> 5) & 63, b0 = G->sky & 31;
  for (int y = 0; y < G_H; y++) { int k = y * 10 / G_H; uint16_t c = (uint16_t)(min(31, r0 + k / 3) << 11 | min(63, g0 + k) << 5 | min(31, b0 + k / 2)); for (int x = 0; x < G_W; x++) bg[y * G_W + x] = c; }
  for (int i = 0; i < 70; i++) { int x = (int)(gRand() * G_W), y = (int)(gRand() * 380); fxBlend(x, y, 0xFFFF, 90 + (int)(gRand() * 150)); if (i % 6 == 0) fxStar(x, y, 3, 0xFFF4, 200); }
  gLookSky();
  for (int x = 0; x < G_W; x++) for (int y = gGround(x); y < G_H; y++) bg[y * G_W + x] = G->ground;
}

// A game's fixed things (a wall of lanterns): painted once into the backdrop. whole: on a fresh backdrop.
void gStill(void (*paint)(int), int k, bool whole) {
  if (whole) { backdrop(); first = true; if (phase != OFF) memcpy(spvCanvas(), bg, G_W * G_H * 2); }   // GOT: mid-frame, the old backdrop stayed on screen
  fxTarget(bg, G_W, G_H);
  fxTrack(stillLo, stillHi);                      // what changed in the backdrop is wiped and re-sent next frame
  paint(k);
  fxTrack(nullptr, nullptr);
  fxTarget(spvCanvas(), G_W, G_H);
}

bool gameStart(int place, const char *id) {
  G = nullptr;
  for (auto g : ALL) if (id && !strcmp(g->id, id)) G = g;
  if (!G) return false;
  if (!bg) bg = (uint16_t *)ps_malloc(G_W * G_H * 2);
  if (!bg) { Serial.println("StoryPin: [game] no memory"); return false; }
  none(wasLo, wasHi); none(stillLo, stillHi);
  rng ^= micros() | 1;
  luck = 0.6f + gRand();
  Serial.printf("StoryPin: [game] luck=%.2f\n", luck);
  at = place; best = storyNum('b', placeAt(place).id); newBest = false; first = true;
  gLookStart(place);
  backdrop();
  G->begin();
  if (G->calm) { phase = PLAY; phaseAt = lastAt = millis(); Serial.printf("StoryPin: [game] start=%s place=%s calm\n", G->id, placeAt(place).id); return true; }
  // REF: CONTRACTS §2aa (v1.21) — a demo first: twice for the first five rounds of a game, then once.
  uint32_t plays = storyNum('t', G->id); storySetNum('t', G->id, plays + 1);   // by game: a place may hold any game
  demoMs = (plays < 5 ? 2 : 1) * DEMO_P;
  phase = DEMO; phaseAt = lastAt = millis();
  Serial.printf("StoryPin: [game] demo=%s plays=%lu ms=%lu\n", G->id, (unsigned long)plays, (unsigned long)demoMs);
  Serial.printf("StoryPin: [game] start=%s place=%s best=%lu\n", G->id, placeAt(place).id, (unsigned long)best);
  return true;
}
void gameStop() {
  if (phase == OFF) return;
  if (phase == PLAY && (uint32_t)G->score() > best) storySetNum('b', placeAt(at).id, G->score());   // a best is kept even when the game is left early
  if (G->end) G->end();
  Serial.printf("StoryPin: [game] stop=%s phase=%d\n", G->id, (int)phase);
  phase = OFF;
  stageRedraw();                                  // the card and its words again
}

// Before drawing: the backdrop back wherever last frame drew (or all of it, the first time).
static void wipe(uint16_t *fb) {
  for (int k = 0; k < NS; k++) { if (stillLo[k] < wasLo[k]) wasLo[k] = stillLo[k]; if (stillHi[k] > wasHi[k]) wasHi[k] = stillHi[k]; }
  none(stillLo, stillHi);
  if (first) { memcpy(fb, bg, G_W * G_H * 2); return; }
  for (int k = 0; k < NS; k++) {
    if (wasHi[k] < wasLo[k]) continue;
    int y0 = k * 16, rows = min(16, G_H - y0), w = wasHi[k] - wasLo[k] + 1;
    for (int r = 0; r < rows; r++) memcpy(fb + (y0 + r) * G_W + wasLo[k], bg + (y0 + r) * G_W + wasLo[k], w * 2);
  }
}
// After drawing: send each strip's range, last frame's and this one's together. GOT: the panel wants even x and widths.
static void push(uint16_t *fb) {
  for (int k = 0; k < NS; k++) {
    int lo = first ? 0 : min(wasLo[k], nowLo[k]), hi = first ? G_W - 1 : max(wasHi[k], nowHi[k]);
    wasLo[k] = nowLo[k]; wasHi[k] = nowHi[k];
    if (hi < lo) continue;
    int y0 = k * 16, rows = min(16, G_H - y0);
    lo &= ~1; int w = min(G_W - lo, (hi - lo + 2) & ~1);
    for (int r = 0; r < rows; r++) memcpy(strip + r * w, fb + (y0 + r) * G_W + lo, w * 2);
    gfx->draw16bitRGBBitmap(lo, y0, strip, w, rows);
  }
  first = false;
}

// WHY the top: a slide anywhere moves a cushion; a tap up here is the way back.
static const int GBX = 233, GBY = 40, GBR = 20;   // the way back: top centre, as in every place
// REF: CONTRACTS §2aa (v1.21) — a paddle glides to the finger's column, from any height, at most 900 px/s. A finger
// the chip loses is followed 0.4 s more (it flickers); only then is it "lost". WHY: swapping between the finger and
// the help frame by frame looked choppy, and help that came at once felt like cheating.
float gSlide(const GameIn &in, float now, bool *lost) {
  static bool held = false; static uint32_t grabAt, logAt, goneAt = 0; static float want = 233;
  uint32_t ms = millis();
  if (in.down) {
    want = 233 + (in.x - 233) * 1.25f; goneAt = 0;   // a little gain: the rim is never needed
    if (!held) { held = true; grabAt = logAt = ms; Serial.printf("StoryPin: [gSlide] grab x=%d y=%d pad=%d\n", in.x, in.y, (int)now); }
    else if (ms - logAt >= 1000) { logAt = ms; Serial.printf("StoryPin: [gSlide] held x=%d y=%d pad=%d\n", in.x, in.y, (int)now); }
  } else if (held) { held = false; goneAt = ms | 1; Serial.printf("StoryPin: [gSlide] lift held=%lums pad=%d\n", (unsigned long)(ms - grabAt), (int)now); }
  bool gone = !in.down && (!goneAt || ms - goneAt > 400);
  if (lost) *lost = gone;
  if (gone) return now;
  float cap = 900 * in.dt;
  return now + constrain((want - now) * min(1.0f, in.dt * 18), -cap, cap);
}
// REF: CONTRACTS §2aa (v1.26) — off by default: with touch fixed (2026-11) the paddle moving itself read as the
// charm playing by itself. A grown-up turns it on in Settings > More. The no-fail rules (wide edges, misses free) stay.
bool gHelp = false;
float gAssist(float now, float to, float dt) { if (!gHelp) return now; float cap = 160 * dt; return now + constrain((to - now) * min(1.0f, dt * 1.5f), -cap, cap); }
static bool backHit(int x, int y) { return (x - GBX) * (x - GBX) + (y - GBY) * (y - GBY) <= (GBR + 18) * (GBR + 18); }
// During the 3-2-1: the move, acted out. A slide game: a glowing finger sliding side to side low on the screen with
// arrows; a tap game: a ring that taps in the middle. WHY: show, don't tell (NN/g: animated instructions worked).
static void howTo(uint32_t ms) {
  if (G->tap) { float p = (ms % 700) / 700.0f; fxRing(233, 300, 14 + (int)(26 * p), 0xFFF4, 230 - (int)(220 * p)); fxDisc(233, 300, 14, 0xFFF4, 200); return; }
  int x = 233 + (int)(110 * sinf(ms / 380.0f)), y = 384;
  fxDisc(x, y, 26, 0xFFF4, 120); gBall(x, y, 12, 0xFFF4);
  for (int s : {-1, 1}) for (int d = 0; d <= 10; d++) for (int k = -d; k <= d; k++) fxBlend(233 + s * (170 - d), y + k, 0xFFF4, 200);
}
static void backDraw() {
  fxDisc(GBX, GBY, GBR + 6, 0x0000, 150); fxRing(GBX, GBY, GBR, 0xFFFF, 200);
  for (int d = 0; d <= 7; d++) for (int y = -d; y <= d; y++) fxBlend(GBX - 8 + d, GBY + y, 0xFFFF, 230);
  for (int y = -2; y <= 2; y++) for (int x = -1; x <= 8; x++) fxBlend(GBX + x, GBY + y, 0xFFFF, 230);
}

void gDuoBadge(int x, int y, bool pip, bool glow, int n, int r, int nx, int ny, int ns) {
  if (glow) fxDisc(x, y, r * 2, pip ? 0x2CCB : 0xFEA0, 70 + (int)(50 * sinf(millis() / 180.0f)));
  if (pip) { gBall(x - r, y, max(3, r / 3), 0xF675); gBall(x + r, y, max(3, r / 3), 0xF675); gBall(x, y + r / 8, r, 0xF675);   // Nutmeg's face
    eFill(x, y - r * 3 / 5, r * 9 / 10, r / 2, 0x2CCB); gBall(x + r * 4 / 5, y - r * 4 / 5, max(2, r / 5), 0xFEA0);
    gBall(x - r / 3, y + r / 8, max(2, r / 8), 0x2124); gBall(x + r / 3, y + r / 8, max(2, r / 8), 0x2124); eFill(x, y + r / 2, max(3, r / 4), max(1, r / 10), 0x78C6); }
  else for (int w = -1; w <= 1; w++) { fxStar(x + w, y, r + 2, 0xFEA0, 255); fxStar(x, y + w, r + 2, 0xFEA0, 255); }
  gNum(nx, ny, n, ns, pip ? 0xBF99 : 0xFFF4);
}
static void hud(uint32_t ms) {
  if (G->calm) return;
  if (!G->rival) gNum(233, 74, G->score(), 6, 0xFFF4);   // elf mode: the game shows both scores itself
  if (!G->secs) return;
  // The time left: gold dots round the rim, from the left over the top to the right, going out one by one.
  float left = 1.0f - min(1.0f, ms / (G->secs * 1000.0f));
  for (int k = 0; k < 36; k++) { float a = 3.1416f + 0.3f + k * (3.1416f - 0.6f) / 35; bool on = k < (int)(left * 36 + 0.99f);
    fxDisc(233 + (int)(220 * cosf(a)), 233 + (int)(220 * sinf(a)), on ? 4 : 2, on ? 0xFEA0 : 0x4208, on ? 255 : 160); }
}
static void finish() {
  int s = G->score();
  newBest = (uint32_t)s > best && s > 0;
  if (newBest) { storySetNum('b', placeAt(at).id, s); best = s; }
  phase = RESULT; phaseAt = millis();
  if (G->end) G->end();
  soundPlay("/snd/shing.wav");
  Serial.printf("StoryPin: [game] over=%s score=%d best=%lu new=%d\n", G->id, s, (unsigned long)best, (int)newBest);
}

void gameFrame() {
  static uint32_t frames = 0, slow = 0, statAt = 0;
  uint32_t now = millis();
  if (now - lastAt < 28) { delay(1); return; }    // ~33 frames a second at most
  float dt = min(0.06f, (now - lastAt) / 1000.0f);
  if (now - lastAt > 50) slow++;
  lastAt = now; lastTouch = now;                  // WHY: a game being watched (a tune playing back) is not an idle screen
  uint16_t *fb = spvCanvas();
  wipe(fb);
  fxTarget(fb, G_W, G_H);
  none(nowLo, nowHi); fxTrack(nowLo, nowHi);
  uint32_t in = now - phaseAt;
  GameIn io = {false, 0, 0, dt, in};
  if (fakeX >= 0) { io.down = true; io.x = fakeX; io.y = fakeY; } else io.down = touchFinger(io.x, io.y);
  if (phase == DEMO) {                            // the move, acted out by a ghost finger on the empty board
    fxDisc(233, 233, 233, 0x0000, 90);              // WHY no G->draw(): its own basket beside the demo's read as two
    bool has = gDemo(G->id, in);
    for (int k = 0; k < (int)(demoMs / DEMO_P); k++) gBall(221 + k * 24 - (int)(demoMs / DEMO_P - 1) * 12, 448, 5, in / DEMO_P > (uint32_t)k ? 0xFEA0 : 0x6B4D);
    if (!has || in >= demoMs) { phase = READY; phaseAt = now; }
  } else if (phase == READY) {                    // three soft beats, so the first move is never a surprise
    int beat = in / 550;
    static int said = -1; if (beat != said && beat < 3) { said = beat; gBlip(beat == 2 ? 784 : 523, 120); } if (beat >= 3) said = -1;
    G->draw();
    if (beat < 3) { fxDisc(233, 210, 70, 0x0000, 150); gNum(233, 180, 3 - beat, 12, 0xFFF4); howTo(in); } else { phase = PLAY; phaseAt = now; }
  } else if (phase == PLAY) {
    G->step(io); G->draw(); hud(in);
    if (G->calm && G->over()) {                   // §2ab: a calm game's own ending has played; back to its place
      if (G->end) G->end();
      phase = OFF; Serial.printf("StoryPin: [game] calm over=%s frames=%lu slow=%lu\n", G->id, (unsigned long)frames, (unsigned long)slow); frames = slow = 0;
      if (choreGame(at)) choreGameDone(at); else stageRedraw();
      return;
    }
    if (!G->calm && ((G->secs && in >= G->secs * 1000u) || (G->over && G->over()))) finish();
  } else {                                        // RESULT: the score, big, with stars for a best
    G->draw();
    // No words: the score big; under it a small star and the best (a ring of stars when this IS the best).
    fxDisc(233, 233, 150, 0x0000, 170);
    if (G->rival) {                               // elf mode: both scores, a ring of stars round the winner (both, if level)
      int a = G->score(), b = G->rival();
      gDuoBadge(168, 200, false, false, a, 30, 168, 250, 8); gDuoBadge(298, 200, true, false, b, 30, 298, 250, 8);
      for (int w = 0; w < 2; w++) if (w ? b >= a : a >= b) for (int k = 0; k < 6; k++) { float t = k * 1.047f + in / 500.0f; fxStar((w ? 298 : 168) + (int)(56 * cosf(t)), 200 + (int)(56 * sinf(t)), 7, 0xFFF4, 255); }
    } else {
      gNum(233, 170, G->score(), 14, newBest ? 0xFEA0 : 0xFFF4);
      if (newBest) for (int k = 0; k < 8; k++) { float a = k * 0.785f + in / 600.0f; fxStar(233 + (int)(128 * cosf(a)), 215 + (int)(118 * sinf(a)), 8, 0xFFF4, 255); }
      else { for (int w = -1; w <= 1; w++) { fxStar(196 + w, 286, 11, 0xFEA0, 255); fxStar(196, 286 + w, 11, 0xFEA0, 255); } gNum(250, 272, (int)best, 6, 0xFEA0); }
    }
    if (in > 3600 && !soundBusy()) { phase = OFF; Serial.printf("StoryPin: [game] fps frames=%lu slow=%lu\n", (unsigned long)frames, (unsigned long)slow); frames = slow = 0; if (choreGame(at)) choreGameDone(at); else stageRedraw(); return; }
  }
  backDraw();
  fxTrack(nullptr, nullptr);
  push(fb);
  frames++;
  if (now - statAt > 5000) { statAt = now; Serial.printf("StoryPin: [game] %s phase=%d score=%d frames=%lu slow=%lu\n", G->id, (int)phase, G->score(), (unsigned long)frames, (unsigned long)slow); }
}

void gameTap(int16_t x, int16_t y) {
  if (phase == OFF) return;
  if (backHit(x, y)) { gameStop(); return; }
  if (phase == DEMO && millis() - phaseAt > 1200) { phase = READY; phaseAt = millis(); Serial.println("StoryPin: [game] demo skipped"); return; }
  if (phase == PLAY && G->tap && y < G_H) G->tap(x, y);
}
