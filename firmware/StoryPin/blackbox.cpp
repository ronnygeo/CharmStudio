// The black box (CONTRACTS §3d, v1.27): why it started, why it slept, what the battery read, kept in NVS so a
// battery-only event can be read back over USB later ("S"). WHY (2026-12-01): shaken on battery it turned off,
// and no log can reach the Mac then. Only rare events are noted (a start, a sleep, an off), so flash wear is nil.
#include "blackbox.h"
#include <Arduino.h>
#include <Preferences.h>
#include <stdarg.h>
#include <time.h>

static const uint8_t N = 16;

void bbNote(const char *fmt, ...) {
  char t[128];
  va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a);
  Serial.printf("StoryPin: %s\n", t);
  Preferences p;
  if (!p.begin("bbox", false)) return;
  uint8_t i = p.getUChar("i", 0) % N;
  char k[4], line[160];
  snprintf(k, sizeof k, "%u", (unsigned)i);
  snprintf(line, sizeof line, "%lu +%lus %s", (unsigned long)time(nullptr), (unsigned long)(millis() / 1000), t);
  p.putString(k, line);
  p.putUChar("i", (i + 1) % N);
  p.end();
}

void bbPrint() {
  Preferences p;
  if (!p.begin("bbox", true)) { Serial.println("StoryPin: [bbox] empty"); return; }
  uint8_t i = p.getUChar("i", 0) % N;
  for (uint8_t n = 0; n < N; n++) {
    char k[4]; snprintf(k, sizeof k, "%u", (unsigned)((i + n) % N));
    String s = p.getString(k, "");
    if (s.length()) Serial.printf("StoryPin: [bbox] %s\n", s.c_str());
  }
  p.end();
}
