// REF: CONTRACTS §2q — the dream spiral. See dream.h.
#include "dream.h"

static const int W = 466, H = 284, LEN_MS = 900;
static uint8_t *ang = nullptr, *rad = nullptr;   // per pixel: the angle (0-255) and the distance from the middle
static uint32_t at = 0, lastAt = 0;
static char last[48] = "";

// WHY the table: atan2 for 132,000 pixels every frame is far too slow; once, at the first spiral, is fine.
static bool table() {
  if (ang) return true;
  ang = (uint8_t *)ps_malloc(W * H); rad = (uint8_t *)ps_malloc(W * H);
  if (!ang || !rad) { free(ang); free(rad); ang = rad = nullptr; return false; }   // degrade: no spiral
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float dx = x - W / 2, dy = y - H / 2;
    ang[y * W + x] = (uint8_t)(int)((atan2f(dy, dx) + 3.14159f) * (255.0f / 6.28318f));
    rad[y * W + x] = (uint8_t)min(255, (int)sqrtf(dx * dx + dy * dy));
  }
  return true;
}

void dreamStart(const char *path) {
  if (!path || !path[0]) return;
  bool same = !strcmp(last, path), walk = !strncmp(path, "/pl/to_", 7)   // a walk-in is its own way of arriving
    || strstr(path, "-found.spv");                // an act's find goes on from its picture
  strlcpy(last, path, sizeof last);
  if (same || walk || millis() - lastAt < 2500) return;
  at = lastAt = millis();
}

// Two arms that turn and open out; where an arm is, the picture is lifted toward a pale lilac. It fades as it goes.
void dreamApply(uint16_t *fb, int w, int h) {
  if (!at || h != H || w != W) return;
  uint32_t ms = millis() - at;
  if (ms >= LEN_MS) { at = 0; return; }
  if (!table()) { at = 0; return; }
  int phase = ms * 420 / LEN_MS, level = ms < LEN_MS / 3 ? 0 : ms < LEN_MS * 2 / 3 ? 1 : 2;
  const uint16_t tint = 0xDEDF;                     // pale lilac
  for (int i = 0, n = W * H; i < n; i++) {
    if (((ang[i] * 2 + rad[i] * 3 - phase) & 255) >= 118) continue;
    uint16_t p = fb[i], half = ((p & 0xF7DE) >> 1) + ((tint & 0xF7DE) >> 1);
    fb[i] = level == 0 ? ((half & 0xF7DE) >> 1) + ((tint & 0xF7DE) >> 1)      // 3/4 lilac
          : level == 1 ? half                                                  // half
          : ((p & 0xF7DE) >> 1) + ((half & 0xF7DE) >> 1);                      // a quarter
  }
}
