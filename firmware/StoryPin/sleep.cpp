// Deep sleep and waking (CONTRACTS §3d): the wake's cause, Off, and the sleep itself. Moved out of board.cpp
// (2026-12-01, the 300-line cap); board.cpp keeps the panel, touch and keys.
#include "board.h"
#include "board_in.h"
#include <esp_sleep.h>
#include "magic.h"
#include "blackbox.h"

// REF: CONTRACTS §3d (v1.16) — one press of either key wakes it from deep sleep.
// WHY no 3 s hold any more (2026-11-26): nothing showed while the key was held and the screen stayed black for
// many seconds after, so a child let go and it went silently back to sleep. A bump in a bag is handled the other
// way round: woken by a key and then never touched, it goes back to sleep within about a minute (napCheck).
static bool keyWoke = false;
bool boardWokeByKey() { return keyWoke; }
// Back to deep sleep before the panel, the touch chip or the amp are up: only the wake keys are armed.
bool sleepRecheckDue() { return halWakeIsSpurious(); }
void sleepAgain() {
  Serial.flush();
  halSleepHold();
  halArmWake();
  delay(120);                                     // let a key that was just let go settle, so it does not wake us again
  esp_deep_sleep_start();
}
// Off (v1.26): a deep sleep either key ends with one press. WHY (2026-12-01): a 2 s hold showed nothing while it was
// held, so a child let go and it slept again; "it won't wake". A bump in a bag sleeps again in a minute (napCheck).
static RTC_DATA_ATTR bool offHeld = false;
static void offCheck() {
  if (!offHeld) return;
  if (!keyWoke) { offHeld = false; return; }      // a reset or a test timer: start as usual
  halKeysBegin();
  offHeld = false;
  Serial.printf("StoryPin: [wake] off: a key: starting (small=%d big=%d)\n", (int)halKeyDown(HAL_KEY_SMALL), (int)halKeyDown(HAL_KEY_BIG));
}
static RTC_DATA_ATTR uint32_t wakes = 0;
uint32_t boardWakes() { return wakes; }
uint32_t wakeWhy = 0;                             // "S": the last wake's cause (2 ext0 small key, 3 ext1 big key, 4 timer)
void noteWake() {
  esp_sleep_wakeup_cause_t why = esp_sleep_get_wakeup_cause();
  wakeWhy = (uint32_t)why; if (why != ESP_SLEEP_WAKEUP_UNDEFINED) wakes++;
  keyWoke = halWakeCause() == HAL_WAKE_SMALL_KEY || halWakeCause() == HAL_WAKE_BIG_KEY;
  if (keyWoke) Serial.printf("StoryPin: [wake] key=%s off=%d: starting\n", halWakeCause() == HAL_WAKE_SMALL_KEY ? "small" : "big", (int)offHeld);
  offCheck();
}
bool boardOff() {
  offHeld = true;
  if (boardSleep(0)) return true;
  offHeld = false;                                // keys never settled: stay up (the caller goes dark)
  return false;
}

// WHY: a key still held at sleep wakes it at once, a reset loop. Armed only after both keys read idle
// 300 ms in a row, waiting at most 2 s; false (stay up, dark) when they never settle.
static bool keysSettled() {
  uint32_t t0 = millis(), quiet = millis();
  while (millis() - t0 < 2000) {
    if (sleepKeyDown()) quiet = millis();
    else if (millis() - quiet >= 300) return true;
    delay(10);
  }
  Serial.printf("StoryPin: [boardSleep] keys busy small=%d big=%d: not sleeping\n", (int)halKeyDown(HAL_KEY_SMALL), (int)halKeyDown(HAL_KEY_BIG));
  return false;
}

// Sleep: panel and touch asleep, the amp held off, then deep sleep. Either key wakes it, and it boots again
// from the top (the banner). The clock keeps running on the RTC timer.
bool boardSleep(uint32_t wakeAfterS) {
  if (!keysSettled()) return false;
  halSleepHold();
  boardTouchSleep();
  magicSleep();                                   // the motion sensor off
  screenSleep();                                  // black and off, held that way
  const char *armed = halArmWake();
  if (wakeAfterS) esp_sleep_enable_timer_wakeup((uint64_t)wakeAfterS * 1000000ULL);   // tests only (USB "Z<s>")
  int mv, chg, tc; halPowerStats(mv, chg, tc);
  bbNote("[boardSleep] deep sleep, timer=%lus mv=%d up=%lus big=%s", (unsigned long)wakeAfterS, mv, (unsigned long)(millis() / 1000), armed);
  Serial.flush();
  delay(50);
  esp_deep_sleep_start();
  return true;
}
