#include "loader.h"
#include <Arduino.h>

struct Slot { char path[48]; Src src; volatile uint8_t st; };   // st: 0 idle, 1 asked, 2 working, 3 ready, 4 failed
static Slot slot[2];
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static TaskHandle_t task = nullptr;

static void loaderTask(void *) {
  for (;;) {
    ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(200));
    for (int i = 0; i < 2; i++) {
      char path[48];
      portENTER_CRITICAL(&mux);
      bool go = slot[i].st == 1;
      if (go) { strlcpy(path, slot[i].path, sizeof path); slot[i].st = 2; }
      portEXIT_CRITICAL(&mux);
      if (!go) continue;
      Src s;
      bool ok = s.open(path);
      portENTER_CRITICAL(&mux);
      bool stale = slot[i].st != 2 || strcmp(slot[i].path, path);   // asked for something else meanwhile
      if (!stale) { slot[i].src = s; slot[i].st = ok ? 3 : 4; }
      portEXIT_CRITICAL(&mux);
      if (stale) { s.close(); i--; }                                 // WHY: go round for the newer ask
    }
  }
}

void loaderBegin() {
  // WHY: core 0 below the sound task (3), so the speaker always wins; on core 1 at the loop's priority it
  // starved behind the frame loop (a voice waited 2.4 s).
  xTaskCreatePinnedToCore(loaderTask, "unpack", 4096, nullptr, 2, &task, 0);
}

void loaderAsk(int i, const char *path) {
  Src old;
  portENTER_CRITICAL(&mux);
  if (slot[i].st == 3) { old = slot[i].src; slot[i].src.release(); }
  strlcpy(slot[i].path, path, sizeof slot[i].path);
  slot[i].st = 1;
  portEXIT_CRITICAL(&mux);
  old.close();
  if (task) xTaskNotifyGive(task);
}

int loaderTake(int i, const char *path, Src &out) {
  int r = 0;
  portENTER_CRITICAL(&mux);
  if (strcmp(slot[i].path, path) || slot[i].st == 0) r = -1;
  else if (slot[i].st == 3) { out = slot[i].src; slot[i].src.release(); slot[i].st = 0; r = 1; }
  else if (slot[i].st == 4) { slot[i].st = 0; r = -1; }
  portEXIT_CRITICAL(&mux);
  return r;
}
