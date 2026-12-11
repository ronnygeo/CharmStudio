#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
// The two side buttons (BOOT on GPIO 0, PWR on GPIO 3 through a transistor) and how they wake a deep sleep.
#include "../../hal/charm_hal.h"
#include "pins.h"
#include <driver/rtc_io.h>
#include <esp_sleep.h>

// GOT: the AXP2101's power-key IRQ flag never cleared here and reported a long press every poll, so the power key is
// read on GPIO 3 instead: PWR -> BSS138 gate (held high by PWRON's pull-up), drain = GPIO 3 with a 10 k pull-up, so
// idle LOW, pressed HIGH. GOT: on battery GPIO 3 can read "pressed" with no finger on it, so the power chip's own
// edges (halKeyEdges, power.cpp) are the second opinion.
void halKeysBegin() {
  rtc_gpio_deinit((gpio_num_t)PIN_KEY_SMALL); rtc_gpio_deinit((gpio_num_t)PIN_KEY_BIG);
  pinMode(PIN_KEY_SMALL, INPUT_PULLUP);
  pinMode(PIN_KEY_BIG, INPUT);
  delayMicroseconds(200);
}
bool halKeyDown(HalKey key) { return key == HAL_KEY_SMALL ? digitalRead(PIN_KEY_SMALL) == LOW : digitalRead(PIN_KEY_BIG) == HIGH; }

HalWake halWakeCause() {
  switch (esp_sleep_get_wakeup_cause()) {
    case ESP_SLEEP_WAKEUP_EXT0: return HAL_WAKE_SMALL_KEY;
    case ESP_SLEEP_WAKEUP_EXT1: return HAL_WAKE_BIG_KEY;
    case ESP_SLEEP_WAKEUP_TIMER: return HAL_WAKE_TIMER;
    default: return HAL_WAKE_COLD;
  }
}

static RTC_DATA_ATTR bool recheck = false;
bool halWakeIsSpurious() { bool due = recheck && esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_TIMER; recheck = false; return due; }

void halSleepHold() {
  pinMode(PA, OUTPUT);
  digitalWrite(PA, LOW);                          // the speaker amp stays off
  gpio_hold_en((gpio_num_t)PA);
  gpio_deep_sleep_hold_en();
}

// The wake keys: BOOT (GPIO 0 low) always; PWR (GPIO 3 high, held low in sleep so only a press lifts it) unless GPIO 3
// already reads high, a phantom from the power line on battery: then a quiet 30 s timer looks again (no screen).
const char *halArmWake() {
  esp_sleep_pd_config(ESP_PD_DOMAIN_RTC_PERIPH, ESP_PD_OPTION_ON);
  rtc_gpio_pullup_en((gpio_num_t)PIN_KEY_SMALL);
  rtc_gpio_pulldown_dis((gpio_num_t)PIN_KEY_SMALL);
  esp_sleep_enable_ext0_wakeup((gpio_num_t)PIN_KEY_SMALL, 0);
  rtc_gpio_deinit((gpio_num_t)PIN_KEY_BIG); pinMode(PIN_KEY_BIG, INPUT); delayMicroseconds(200);
  recheck = digitalRead(PIN_KEY_BIG) == HIGH;
  if (recheck) { esp_sleep_enable_timer_wakeup(30ULL * 1000000ULL); return "phantom: 30 s look"; }
  esp_sleep_enable_ext1_wakeup(1ULL << PIN_KEY_BIG, ESP_EXT1_WAKEUP_ANY_HIGH);
  rtc_gpio_pullup_dis((gpio_num_t)PIN_KEY_BIG); rtc_gpio_pulldown_en((gpio_num_t)PIN_KEY_BIG);   // GOT: held low in sleep, or it woke at once
  return "armed";
}
#endif  // CHARM_BOARD_WAVESHARE_175C
