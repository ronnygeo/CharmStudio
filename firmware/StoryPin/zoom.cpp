// REF: CONTRACTS §2o — a closer look. See zoom.h.
#include "zoom.h"
#include "board.h"
#include "chores.h"
#include "stage.h"
#include "story.h"

static const int BAND = 284, HOLD_MS = 900, STILL_PX = 22, IDLE_MS = 20000;
static bool on = false, down = false, moved = false;
static int cx = 233, cy = 142;                  // the spot at the middle of the zoomed view, in picture pixels
static int16_t sx = 0, sy = 0, lx = 0, ly = 0;
static uint32_t downAt = 0, lastAt = 0;
static int zoomPlace = -1;
static uint16_t *tmp = nullptr;

bool zoomActive() { return on; }

static void end(const char *why) {
  if (!on) return;
  on = false;
  Serial.printf("StoryPin: [zoom] off why=%s\n", why);
}

void zoomLoop() {
  bool can = mode == WAIT && storyReady && choreAt(place);   // enclosures only: elsewhere a tap already walks somewhere
  if (!can || place != zoomPlace) { end("left"); zoomPlace = place; }
  if (on && millis() - lastAt > IDLE_MS) end("idle");
  int16_t x, y;
  bool f = touchFinger(x, y) && y < BAND;
  if (f && !down) { down = true; moved = false; downAt = millis(); sx = lx = x; sy = ly = y; }
  if (f) {
    if (abs(x - sx) + abs(y - sy) > STILL_PX) moved = true;
    if (on && moved) {                              // drag: the picture follows the finger
      cx = constrain(cx - (x - lx) / 2, 117, 349); cy = constrain(cy - (y - ly) / 2, 71, 213);
      lastAt = millis();
    } else if (!on && can && !moved && millis() - downAt >= HOLD_MS) {
      on = true; cx = constrain((int)x, 117, 349); cy = constrain((int)y, 71, 213); lastAt = millis(); moved = true;   // moved: this hold is not also a tap-out
      Serial.printf("StoryPin: [zoom] on at=%d,%d place=%s\n", cx, cy, placeAt(place).id);
    }
    lx = x; ly = y;
  }
  if (!f && down) {                                 // finger up: a quick still tap while zoomed zooms back out
    down = false;
    if (on && !moved && millis() - downAt < 400) end("tap");
  }
}

// 2x, in place, from a copy: each source pixel becomes four, with the in-between ones averaged so it is not blocky.
void zoomApply(uint16_t *fb, int w, int h) {
  if (!on || h != BAND) return;
  if (!tmp) tmp = (uint16_t *)ps_malloc(466 * BAND * 2);
  if (!tmp) { end("no memory"); return; }           // degrade: no zoom, the picture as it is
  memcpy(tmp, fb, w * h * 2);
  int sx0 = constrain(cx - w / 4, 0, w / 2), sy0 = constrain(cy - h / 4, 0, h / 2);
  for (int y = 0; y < h; y += 2) {
    const uint16_t *s = tmp + (sy0 + y / 2) * w + sx0;
    uint16_t *d = fb + y * w;
    for (int x = 0; x < w; x += 2) {
      uint16_t a = s[x / 2], b = s[min(x / 2 + 1, w / 2 - 1)];
      d[x] = a;
      if (x + 1 < w) d[x + 1] = ((a & 0xF7DE) >> 1) + ((b & 0xF7DE) >> 1);
    }
    if (y + 1 < h) memcpy(d + w, d, w * 2);
  }
}
