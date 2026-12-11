#include "boottrace.h"
#include <Arduino.h>

static const char *names[16];
static uint32_t at[16], slow[4];
static const char *slowName[4];
static int n = 0, ns = 0;
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;

void bootMark(const char *name) {
  uint32_t t = millis();
  portENTER_CRITICAL(&mux);
  bool seen = false;
  for (int i = 0; i < n; i++) if (names[i] == name) seen = true;
  if (!seen && n < 16) { names[n] = name; at[n++] = t; }
  portEXIT_CRITICAL(&mux);
}

void bootSlow(const char *name, uint32_t ms) {
  if (millis() > 10000) return;
  portENTER_CRITICAL(&mux);
  int i = 0;
  while (i < ns && slowName[i] != name) i++;
  if (i == ns && ns < 4) { slowName[ns] = name; slow[ns++] = 0; }
  if (i < ns && ms > slow[i]) slow[i] = ms;
  portEXIT_CRITICAL(&mux);
}

void bootLog() {
  Serial.print("StoryPin: [boot] ms");
  for (int i = 0; i < n; i++) Serial.printf(" %s=%u", names[i], (unsigned)at[i]);
  for (int i = 0; i < ns; i++) Serial.printf(" worst-%s=%u", slowName[i], (unsigned)slow[i]);
  Serial.println();
}
