// REF: CONTRACTS §2n (v1.24) — rhythm: the spot plays a beat, the child taps it back (generous: ±40% or ±350 ms; the third
// try always passes). Blow: breath over the room's own sound fills a ring (the door's mic, §2j). Taps do both.
#include "findmore.h"
#include <algorithm>
#include "games.h"
#include "src/hal/charm_hal.h"
#include "sound.h"
#include "stage.h"
#include "tapfx.h"

static const uint16_t GOLD = 0xFEA0, WARM = 0xFFF4;
static int16_t sx = 233, sy = 142;
// rhythm
enum Beat { DEMO, LISTEN };
static Beat st = DEMO;
static int nb = 0, played = 0, got = 0, tries = 0, replays = 0;
static uint16_t beat[4]; static uint32_t tapAt[4], demoAt = 0, listenAt = 0, flashAt = 0;
static float slow = 1;

void beatSetup(JsonArray b, int16_t x, int16_t y) {
  sx = x; sy = y; nb = 0;
  for (JsonVariant v : b) if (nb < 4) beat[nb++] = (uint16_t)constrain((int)(v | 0), 0, 4000);
  if (nb < 2) { beat[0] = 0; beat[1] = 450; beat[2] = 900; nb = 3; }   // a beat too short: three even knocks
  st = DEMO; played = got = tries = replays = 0; demoAt = 0; slow = 1; flashAt = 0;
}

static void demoAgain(uint32_t now, uint32_t wait) { st = DEMO; played = 0; got = 0; demoAt = now + wait; }

bool beatLoop(uint32_t armAt) {
  uint32_t now = millis();
  if (!demoAt) demoAt = armAt + 500;
  if (st == DEMO) {
    if (now < demoAt) return false;
    while (played < nb && now >= demoAt + (uint32_t)(beat[played] * slow)) { soundBlip(gPenta(played * 2), 150); flashAt = now; played++; }
    if (played >= nb && now >= demoAt + (uint32_t)(beat[nb - 1] * slow) + 450) {   // WHY 450: the last knock's glow plays out
      st = LISTEN; listenAt = now; got = 0;
      Serial.printf("StoryPin: [find] rhythm listen beats=%d slow=%.2f try=%d\n", nb, slow, tries + 1);
    }
    return false;
  }
  if (got > 0 && now - tapAt[got - 1] > 2500) {    // stopped part way: a gentle shimmer, the beat again a little slower
    tries++; slow = min(1.8f, slow * 1.2f);
    Serial.printf("StoryPin: [find] rhythm part=%d of %d: again try=%d\n", got, nb, tries);
    tapfxStart(TAPFX_BURST, 2, sx, sy, sx, sy);
    if (tries >= 3) return true;
    demoAgain(now, 900); return false;
  }
  if (got == 0 && now - listenAt > 9000 && replays < 3) { replays++; demoAgain(now, 0); }   // waiting: the beat once more
  if (got < nb) return false;
  tries++;
  bool ok = true;
  for (int i = 1; i < nb; i++) {
    float want = (beat[i] - beat[i - 1]) * slow, was = (float)(tapAt[i] - tapAt[i - 1]);
    if (fabsf(was - want) > max(350.0f, 0.4f * want)) ok = false;
  }
  Serial.printf("StoryPin: [find] rhythm tapped=%d match=%d try=%d\n", got, ok, tries);
  if (ok || tries >= 3) return true;               // WHY the third try passes: a young child's beat is their own
  tapfxStart(TAPFX_BURST, 2, sx, sy, sx, sy);
  slow = min(1.8f, slow * 1.2f);
  demoAgain(now, 900);
  return false;
}

void beatTap(int16_t, int16_t) {
  if (st != LISTEN || got >= nb) return;           // WHY taps in the beat itself are not counted: it is still playing
  tapAt[got] = millis();
  soundBlip(gPenta(got * 2), 130);
  tapfxStart(got ? TAPFX_BURST : TAPFX_RING, got + 1, sx, sy, sx, sy);
  got++;
}

void beatDraw() {
  uint32_t t = millis(), e = t - flashAt;
  if (st == DEMO && e < 420) { int r = 24 + (int)(40 * e / 420); fxRing(sx, sy, r, GOLD, 240 - (int)(200 * e / 420)); fxDisc(sx, sy, 26, WARM, 200 - (int)(150 * e / 420)); }
  float p = 0.5f + 0.5f * sinf(t / 180.0f);
  fxDisc(sx, sy, 22, WARM, st == LISTEN ? 60 + (int)(60 * p) : 50);
  fxRing(sx, sy, 30 + (st == LISTEN ? (int)(6 * p) : 0), GOLD, 200);
  for (int i = 0; i < nb; i++) {                   // a dot for each beat, lit as it is tapped back
    int dx = (i - (nb - 1) / 2.0f) * 22;
    bool on = st == LISTEN ? i < got : i < played;
    fxDisc(sx + dx, sy + 52, on ? 7 : 5, on ? GOLD : WARM, on ? 250 : 120);
  }
}

// blow. WHY the task owns the mic (2026-11-30): a stop on the loop slept 30 ms and could pull the mic out
// from under a read. Now the loop only asks; the task turns it on and off between reads.
static TaskHandle_t task = nullptr;
static volatile bool want = false, listening = false, micOk = false, ready = false;
static volatile float level = 0, breath = 0, floorDb = -60;   // breath: what the blowing filled; taps kept apart (no lost update)
static float tapFill = 0, shown = 0, lvShown = 0;

static void blowTask(void *) {
  static int16_t pcm[320];
  static float hist[150], tmp[150];
  for (;;) {
    if (!want) { if (micOk) { halMicOff(); micOk = false; } listening = ready = false; vTaskDelay(pdMS_TO_TICKS(30)); continue; }
    if (!micOk) { micOk = halMicOn(); if (!micOk) { Serial.println("StoryPin: [find] blow mic failed (taps do it)"); want = false; continue; } }
    listening = true;
    int n = 0;
    // GOT (2026-11-30, on the charm): the first frames after the mic wakes climb as it settles; a floor taken from
    // them made the room itself read as breath and the find solved itself in under a second. Skip 0.3 s first.
    uint32_t quietUntil = millis() + 300;
    while (want) {
      if (soundMicRead(pcm, 320) != 320) { vTaskDelay(pdMS_TO_TICKS(5)); continue; }
      if (soundBusy() || soundBlipping()) { quietUntil = millis() + 150; level = 0; continue; }   // WHY: never hear our own voice or chimes
      if (millis() < quietUntil) continue;
      double s = 0;
      for (int i = 0; i < 320; i++) s += (double)pcm[i] * pcm[i];
      float db = 10 * log10f((float)(s / 320) / (32768.0f * 32768.0f) + 1e-12f);
      hist[n % 150] = db; n++;
      int m = min(n, 150);
      if (n % 5 == 0) { memcpy(tmp, hist, m * sizeof(float)); std::sort(tmp, tmp + m); floorDb = tmp[m / 10]; }
      ready = n >= 15;                               // WHY 15 (0.3 s after the settle): the old 25 left 0.9 s where blowing did nothing
      float over = db - floorDb;
      level = ready ? constrain((over - 4) / 22, 0.0f, 1.0f) : 0;
      // WHY a fill, not one burst: a child blows in puffs; a pause loses a little
      // GOT (2026-11-30, on the charm): at 10 dB and 0.7 s, talk in the room filled it unasked; a breath on the mic
      // is far louder than a voice across the room. 14 dB, 1 s in all, and pauses drain it faster.
      if (ready && over >= 14) breath = min(1.0f, breath + 0.02f);
      else breath = max(0.0f, breath - 0.006f);
    }
    listening = ready = false;
  }
}

void blowReset() { breath = 0; tapFill = 0; shown = 0; level = 0; }
void blowStart() {
  if (!task) xTaskCreatePinnedToCore(blowTask, "blow", 4096, nullptr, 1, &task, 0);
  want = true;
  soundMusicHold(true);                            // WHY: the scene's music through the speaker read as breath
  Serial.println("StoryPin: [find] blow mic wanted");
}
void blowStop() { if (!want) return; want = false; soundMusicHold(false); Serial.println("StoryPin: [find] blow mic off"); }
float blowLevel() { return listening ? (float)level : 0; }
static float fillNow() { return min(1.0f, breath + tapFill); }
void blowTap() { tapFill = min(1.0f, tapFill + 0.34f); Serial.printf("StoryPin: [find] blow tap fill=%.2f\n", fillNow()); }
bool blowLoop() {
  static uint32_t logAt = 0;
  if (millis() - logAt > 1000) { logAt = millis(); Serial.printf("StoryPin: [find] blow level=%.2f fill=%.2f floor=%.1f ready=%d\n", (float)level, fillNow(), (float)floorDb, (int)ready); }
  return fillNow() >= 1;
}

void blowDraw(int16_t x, int16_t y) {
  uint32_t t = millis();
  shown += (fillNow() - shown) * 0.35f;            // WHY eased: a tap's third no longer jumps 12 dots at once
  lvShown += (level - lvShown) * 0.3f;             // and the glow does not strobe with every 20 ms of sound
  float f36 = 36 * shown; int n = (int)f36;
  for (int k = 0; k < 36; k++) { float a = -1.5708f + k * 0.1745f; float on = k < n ? 1 : k == n ? f36 - n : 0;
    fxDisc(x + (int)(46 * cosf(a)), y + (int)(46 * sinf(a)), 2 + (int)(3 * on), on > 0 ? GOLD : WARM, ready ? 90 + (int)(160 * on) : 50); }
  fxDisc(x, y, 22, WARM, 60 + (int)(140 * lvShown));
  int m = 2 + (int)(10 * lvShown);                   // the breath: sparkles stream up and away, more as the blow gets harder
  for (int k = 0; k < m; k++) {
    int age = (int)((t / 16 + k * 37) % 60);
    fxStar(x + (int)(28 * sinf(k * 1.7f + age * 0.12f)), y - 20 - age * 2, 4 + (k & 1) * 2, k & 1 ? 0xFFFF : GOLD, 230 - age * 3);
  }
  if (millis() - lastTouch > 6000 && lvShown < 0.1f && shown < 0.05f) {   // the hint: three soft puffs drift toward the spot
    for (int k = 0; k < 3; k++) { int u = (int)((t / 20 + k * 22) % 66); fxDisc(x - 4 + k * 4, y + 90 - u, 6 - u / 14, 0xFFFF, 200 - u * 3); }
  }
}
