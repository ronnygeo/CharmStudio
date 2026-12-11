// REF: CONTRACTS §2ab — the cooking class. Each step is one move the child makes with their hands, answered at once by
// the food changing; a shake or a tap always moves it on too, so no step can stall a child (THE RULES, §2aa).
#include "cook.h"
#include "cook_kit.h"
#include <LittleFS.h>
#include "clock.h"
#include "games.h"
#include "magic.h"
#include "sound.h"
#include "story.h"
#include "tapfx.h"
#include "findmore.h"

Cook ck;
static int forced = -1;
static uint32_t servedAt, stepAt, doneAt, lastIn, animAt, chimeAt, shakeSeen, bakeAt, pourUntil, hopAt;
static int anim = -1, chime = -1, topN, tgt;      // anim: the item, cut or drop moving now; tgt: POUR's target
static float spoonA, pinX = 233, flame, pourX, flipH;
static bool over, wasDown, pouring;
static int16_t downY, lastX = -1, lastY;
static Drop falling;
struct Pop { int16_t x, y; uint32_t at; uint16_t c; };
static Pop pops[6]; static int popK, tick, bakeTick;
static uint32_t splashAt; static uint16_t splashC;
static uint32_t siftAt, crackAt, puffAt; static float squish, jig, toolX = 233, toolA;   // SIFT, the egg, BLOW, KNEAD, WHISK
static const int16_t SLOT[3][2] = {{116, 206}, {233, 168}, {350, 206}};   // ADD: where the ingredients wait

static uint32_t today() { if (!clockOk()) return 0; time_t t = time(nullptr); struct tm m; localtime_r(&t, &m); return (uint32_t)(m.tm_year * 366 + m.tm_yday + 1); }
static JsonArray list(int p) { return storyPlaceObj(p)["chore"]["cook"]; }
bool cookJob(int p) { return p > 0 && !strcmp(storyPlaceObj(p)["chore"]["game"] | "", "cook"); }
static int pickFor(int p) {                       // the next recipe on each new cooking day; no clock: by times done
  int n = list(p).size(); if (!n) return -1;
  if (forced >= 0) return forced % n;
  uint32_t d = today(), last = storyNum('k', "day");
  if (!d) return storyNum('n', placeAt(p).id) % n;
  return !last ? 0 : last == d ? storyNum('k', "idx") % n : (storyNum('k', "idx") + 1) % n;
}
bool cookDoneToday() { uint32_t d = today(); return d && storyNum('k', "done") == d; }
// WHY the served line again once cooked: no new recording, and it says what was made today.
const char *cookLine(int p, bool voice) {
  if (!cookJob(p)) return nullptr;
  int k = pickFor(p); if (k < 0) return nullptr;
  bool done = cookDoneToday();
  if (voice && done && servedAt && millis() - servedAt < 20000) return "/-";   // WHY: the finale just said it; "" would fall back to the place's voice
  return storyStr(list(p)[k][done ? (voice ? "done_voice" : "done") : (voice ? "ready_voice" : "ready")]);
}
void cookPick(int k) { forced = k; Serial.printf("StoryPin: [cook] pick=%d\n", k); }

static Step cur() { return ck.si < ck.r->n ? ck.r->step[ck.si] : SERVE; }
static bool pot() { return ck.r->dish == MUG; }
static void say(const char *key, int k) {
  JsonObject R = list(gamePlace())[pickFor(gamePlace())];
  const char *v = k < 0 ? storyStr(R[key]) : storyStr(R[key][k]);
  if (*v && LittleFS.exists(v)) soundPlay(v);
}
static void pop(int x, int y, uint16_t c) { pops[popK++ % 6] = {(int16_t)x, (int16_t)y, millis() | 1, c}; }
static void paint(int);
static void enter(int si) {
  ck.si = si; stepAt = millis(); doneAt = 0; anim = -1; topN = 0; tgt = 0; lastX = -1; pouring = false; tick = -1;
  if (cur() == POUR) pourX = ck.r->dish == CUPS ? CUP[0][0] : 233;
  ck.work = 0; squish = jig = toolA = 0; toolX = 233; siftAt = puffAt = 0;
  if (cur() == BLOW) blowStart(); else blowStop();   // §2ab v1.26: the mic only while the cocoa wants a blow
  gStill(paint, si, true);
  Serial.printf("StoryPin: [cook] recipe=%s step=%d/%d kind=%d\n", ck.r->id, si + 1, ck.r->n, (int)cur());
  if (si < ck.r->n) say("step_voices", si); else say("done_voice", -1);
}
static void complete(int x, int y) {
  if (doneAt) return;
  doneAt = millis() | 1; chime = 0; chimeAt = doneAt; hopAt = doneAt;
  for (int k = 0; k < 3; k++) pop(x - 60 + k * 60, y - (k & 1) * 30, k & 1 ? RGB(255, 255, 255) : RGB(255, 212, 0));
  Serial.printf("StoryPin: [cook] step done=%d ms=%lu\n", ck.si + 1, (unsigned long)(doneAt - stepAt));
}

// The scene's fixed part, into the backdrop: repainted whole at each step and when something lands for good.
static void paint(int) {
  kitchen();
  switch (cur()) {
    case ADD: case STIR: vessel(pot()); break;
    case HEAT: stove(); vessel(true); break;
    case SIFT: case WHISK: vessel(pot()); break;
    case KNEAD: break;                               // the dough on the counter is drawn live
    case BLOW: served(1, 233, 300); break;
    case CUT: dough(1);
      for (int k = 0; k < 3; k++) {
        if (ck.cut >> k & 1) {                     // WHY the edge and the lighter top: raw on raw dough did not show
          piece(ck.r->shape, PIECE[k][0], PIECE[k][1] + 5, 40, RGB(120, 80, 50), 150);
          piece(ck.r->shape, PIECE[k][0], PIECE[k][1] - 3, 37, mix565(ck.r->raw, RGB(150, 96, 50), 0.45f));
          piece(ck.r->shape, PIECE[k][0], PIECE[k][1] - 4, 33, mix565(ck.r->raw, RGB(255, 255, 255), 0.2f));
        }
        else piece(ck.r->shape, PIECE[k][0], PIECE[k][1], 37, RGB(255, 255, 255), 60);
      } break;
    case POUR: if (ck.r->dish == CUPS) for (int k = 0; k < 3; k++) target(CUPS, k); else target(ck.r->dish == MUG ? MUG : STACK, 0); break;
    case BAKE: oven(); break;
    case FLIP: if (ck.r->dish == STACK) target(STACK, 0); break;   // pizza: a dough toss over the counter
    case ROLL: break;
    default: served(1, 233, 300); break;
  }
}
static void paintSeg(int i) { traceDraw(i); }     // only what is new: the dish under it is already there
static void paintDrop(int i) { dropDraw(ck.drop[i], 0); }
static void land() {                                // a topping lands: it is part of the dish from now on
  if (ck.nd < 20) ck.drop[ck.nd++] = falling;
  topN++; anim = -1; gBlip(gPenta(2 + topN % 6), 60); pop(falling.x, falling.y, RGB(255, 255, 255));
  gStill(paintDrop, ck.nd - 1, false);
  if (topN >= topWant(*ck.r, ck.si)) complete(233, 280);
}

// A touch (a tap, or a shake standing in for one at the step's own spot).
static void tap(int16_t x, int16_t y) {
  uint32_t now = millis(); lastIn = now;
  if ((x - ELF_X) * (x - ELF_X) + (y - ELF_Y) * (y - ELF_Y) < 44 * 44) { hopAt = now; gBlip(1175, 50); return; }   // the elf: a hop and a chime
  if (doneAt || now - stepAt < 250) return;
  switch (cur()) {
    case ADD: {
      if (anim >= 0) return;
      long bd = 1L << 30; int k0 = -1; for (int k = 0; k < 3; k++) { if (ck.added >> k & 1) continue; long d = (long)(x - SLOT[k][0]) * (x - SLOT[k][0]) + (long)(y - SLOT[k][1]) * (y - SLOT[k][1]); if (d < bd) { bd = d; k0 = k; } }
      if (k0 < 0) return;
      // v1.26: an egg takes two taps, a crack and then the plop. WHY: the one thing in a kitchen children ask to do.
      if (ck.r->item[k0] == EGG && !(ck.cracked >> k0 & 1)) { ck.cracked |= 1 << k0; crackAt = now; gBlip(1760, 25); gBlip(1319, 35); return; }
      anim = k0; animAt = now; gBlip(gPenta(ck.blobs + 3), 50); break;
    }
    case STIR: ck.stir += 0.7f; spoonA += 0.7f; break;
    case SIFT: siftAt = now; ck.work += 0.2f; jig = 16; gBlip(gPenta(4 + (int)(ck.work * 5)), 30); break;
    case KNEAD: ck.work += 0.12f; squish = 1; gBlip(196 + (int)(ck.work * 200), 50); break;
    case WHISK: ck.work += 0.1f; toolA = toolA > 0 ? -1 : 1; gBlip(gPenta(3 + (int)(ck.work * 6)), 25); break;
    case BLOW: ck.work += 0.18f; puffAt = now; gBlip(523, 60); break;   // a tap is a little puff of air
    case ROLL: anim = 1; pourX = pinX < 233 ? 326 : 140; break;   // the pin rolls across by itself
    case CUT: {
      if (anim >= 0) return;
      long bd = 1L << 30; for (int k = 0; k < 3; k++) { if (ck.cut >> k & 1) continue; long d = (long)(x - PIECE[k][0]) * (x - PIECE[k][0]) + (long)(y - PIECE[k][1]) * (y - PIECE[k][1]); if (d < bd) { bd = d; anim = k; } }
      animAt = now; break;
    }
    case BAKE: if (!bakeAt) { bakeAt = now | 1; gBlip(392, 80); } else pop(233, 298, RGB(255, 180, 80)); break;
    case POUR: pourUntil = now + 450; break;
    case HEAT: pourUntil = now + 600; break;
    case FLIP: if (anim < 0) { anim = 0; animAt = now; gBlip(659, 40); } break;
    case TRACE: if (ck.nt < 198) { int16_t ox, oy; uint8_t kk; foodSpot(x, y, ox, oy, kk); ck.tx[ck.nt] = ox; ck.ty[ck.nt++] = oy; ck.tx[ck.nt++] = -1; ck.traced += 60; gStill(paintSeg, ck.nt - 2, false); gBlip(gPenta(4), 40); } break;
    case TOP: if (anim >= 0) land(); if (doneAt) return; falling.top = topNow(); foodSpot(x, y, falling.x, falling.y, falling.k); anim = 0; animAt = now; break;
    case SERVE: hopAt = now; pop(ELF_X, ELF_Y - 40, RGB(255, 140, 170));    // a taste: a crunch, or a slurp-pop
      if (!soundBusy()) { const char *f = ck.r->dish == TRAY || ck.r->dish == PIZZA ? "/snd/fx-crunch.wav" : "/snd/pop.wav"; if (LittleFS.exists(f)) soundPlay(f); }
      for (int k = 0; k < 5; k++) pop(x - 40 + (int)(gRand() * 80), y - 30 + (int)(gRand() * 40), k & 1 ? RGB(255, 236, 160) : RGB(255, 255, 255)); break;
  }
}
#include "cook_play.h"
