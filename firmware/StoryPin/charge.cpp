#include "spv.h"
#include "charge.h"
#include "board.h"

static int pct = -1;
static bool vbus = false, charging = false, known = false;
static uint32_t badgeUntil = 0;
static const char *shown = "none";

static uint16_t gold(uint8_t l) { return RGB565(240 * l / 255, 200 * l / 255, 110 * l / 255); }

static const char *indicator() {
  if (badgeUntil && millis() < badgeUntil) return "badge";
  if (charging) return "bolt";
  if (!vbus && pct >= 0 && pct < 20) return "low";   // §3b: the same rule as the tired star and status low
  return "none";
}

void chargeLoop(bool awake) {
  static uint32_t at = 0;
  if (!awake || (known && millis() - at < 5000)) return;
  at = millis();
  int p;
  bool v, c;
  halPowerRead(p, v, c);
  if (known && v != vbus) badgeUntil = millis() + 3000;   // plugged in or out
  bool changed = !known || p != pct || v != vbus || c != charging;
  pct = p; vbus = v; charging = c; known = true;
  const char *ind = indicator();
  if (changed || strcmp(ind, shown)) {
    shown = ind;
    Serial.printf("StoryPin: [power] charging=%d vbus=%d pct=%d indicator=%s\n", charging, vbus, pct, ind);
  }
}

// A lightning bolt about 24 px tall, centred on (cx, cy).
static void bolt(int cx, int cy, uint16_t c) {
  gfx->fillTriangle(cx + 4, cy - 12, cx - 7, cy + 2, cx + 2, cy + 1, c);
  gfx->fillTriangle(cx - 4, cy + 12, cx + 7, cy - 2, cx - 2, cy - 1, c);
}

static void battery(int x, int y, int w, int h, uint16_t edge, uint16_t fill, int level) {
  gfx->drawRoundRect(x, y, w, h, 3, edge);
  gfx->fillRect(x + w, y + h / 3, 3, h - 2 * (h / 3), edge);   // the nub
  int inner = (w - 4) * constrain(level, 0, 100) / 100;
  if (inner > 0) gfx->fillRect(x + 2, y + 2, inner, h - 4, fill);
}

void chargeOverlay() {
  const char *ind = indicator();
  if (strcmp(ind, "none") || strcmp(shown, "none")) spvForget(0, 63);   // the mark is drawn over the band; its going too
  if (strcmp(ind, shown)) { shown = ind; Serial.printf("StoryPin: [power] charging=%d vbus=%d pct=%d indicator=%s\n", charging, vbus, pct, ind); }
  if (!strcmp(ind, "badge")) {
    gfx->fillRoundRect(189, 12, 88, 44, 12, RGB565(20, 16, 40));
    battery(203, 22, 56, 24, RGB565_WHITE, vbus ? RGB565(110, 210, 120) : RGB565(168, 159, 201), pct < 0 ? 0 : pct);
    if (vbus) bolt(231, 34, RGB565(240, 200, 110));
  } else if (!strcmp(ind, "bolt")) {
    uint8_t l = 150 + (uint8_t)(105 * (0.5f + 0.5f * sinf(millis() / 250.0f)));
    bolt(233, 22, gold(l));
  } else if (!strcmp(ind, "low")) {
    battery(218, 15, 28, 14, RGB565(230, 60, 60), RGB565(230, 60, 60), 15);
  }
}

const char *chargeText(char *out, size_t n) {
  if (!known) { int p; bool v, c; halPowerRead(p, v, c); pct = p; vbus = v; charging = c; known = true; }
  const char *what = pct < 0 ? "No battery" : vbus && charging ? "Charging" : vbus ? "Full" : "On battery";
  if (pct < 0) strlcpy(out, what, n); else snprintf(out, n, "%d%% %s", pct, what);
  return out;
}
