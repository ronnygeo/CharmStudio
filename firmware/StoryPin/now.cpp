#include "now.h"
#include <Arduino.h>
#include "ble.h"
#include "cues.h"
#include "door.h"
#include "spv.h"
#include "stage.h"
#include "wall.h"

// JSON-safe copy of s, cut to at most max bytes on a UTF-8 boundary.
static void put(char *out, size_t n, const char *s, size_t max) {
  size_t o = 0, used = 0;
  for (; *s && o + 3 < n; s++) {
    if (used >= max && ((uint8_t)*s & 0xC0) != 0x80) break;
    if (*s == '"' || *s == '\\') { if (used + 2 > max) break; out[o++] = '\\'; used++; }
    if ((uint8_t)*s < 0x20) continue;
    out[o++] = *s; used++;
  }
  out[o] = 0;
}

static bool test = false;                          // USB "Nnow": compose and log the line without a phone
void nowTest(bool on) { test = on; }

void nowLoop() {
  static String last;
  static bool wasLinked = false;
  bool linked = bleLinked();
  if (!linked && !test) { wasLinked = false; return; }
  int pg = 0, of = 1;
  const char *words = spvFull() ? "" : cueText(pg, of);
  char key[200];
  snprintf(key, sizeof key, "%s|%d|%d|%s|%d", clipPath ? clipPath : "", pg, of, words, doorShowing);
  if (wasLinked && last == key) return;
  wasLinked = true;
  last = key;
  char w[130], j[200], sign[48] = "";
  put(w, sizeof w, words, 120);
  const char *sg = wallSign();
  if (sg && sg[0]) snprintf(sign, sizeof sign, ",\"sign\":\"%s\"", sg);
  bool loop = mode == WAIT || mode == HUNT || doorShowing;
  snprintf(j, sizeof j, "{\"clip\":\"%s\",\"t\":%lu,\"loop\":%d,\"pg\":%d,\"of\":%d,\"words\":\"%s\",\"door\":%d%s}", clipPath ? clipPath : "",
           (unsigned long)(millis() - clipAt), loop, pg, of, w, doorShowing, sign);
  if (strlen(j) > 180) {                            // keep the line inside 180 B: the words give way
    size_t over = strlen(j) - 180;
    put(w, sizeof w, words, strlen(w) > over + 3 ? strlen(w) - over - 3 : 0);
    snprintf(j, sizeof j, "{\"clip\":\"%s\",\"t\":%lu,\"loop\":%d,\"pg\":%d,\"of\":%d,\"words\":\"%s\",\"door\":%d%s}", clipPath ? clipPath : "",
             (unsigned long)(millis() - clipAt), loop, pg, of, w, doorShowing, sign);
  }
  bleNow(j);
  Serial.printf("StoryPin: [now] clip=%s pg=%d/%d len=%u\n", clipPath ? clipPath : "-", pg, of, (unsigned)strlen(j));
  if (test) Serial.printf("StoryPin: [now] %s\n", j);
}
