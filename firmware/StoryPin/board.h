// What the engine uses of the board: services built on the hardware contract (src/hal/charm_hal.h).
#pragma once
#include "src/hal/charm_hal.h"

extern Arduino_GFX *gfx;

bool boardBegin();                      // display and touch; false only when the display itself fails
extern volatile bool touchGo;
                                        // (i2cHold: charm_hal.h) the touch chip is read only once this is set (after the first frame)
bool touchTap(int16_t &x, int16_t &y, uint32_t &at);   // one tap and when the finger landed (millis); false when none waits
void touchInject(int16_t x, int16_t y);  // tests: a tap through the same queue
uint32_t touchLast();                   // millis() of the last contact, for waking and the idle timer
bool touchRub();                        // one rub, counted by the touch task (the first slide, then each stroke); false when none waits
void touchSense(int level);             // how easily a touch counts: 1 low, 2 normal, 3 high (Advanced settings)
int touchSenseLevel();
bool touchFinger(int16_t &x, int16_t &y);   // where the finger is while it is down (read every 8 ms)
// The two side buttons: BOOT (GPIO 0) and PWR (GPIO 3).
// SHORT: a press. BOOT only: LONG at 1.5 s (settings), SLEEP at 3 s, off at 6 s on release. PWR: short only.
enum Press { PRESS_NONE, PRESS_SHORT, PRESS_LONG, PRESS_SLEEP, PRESS_BOTH };   // SLEEP: BOOT held 3 s; BOTH: both held 2 s
enum Button { BTN_BOOT, BTN_POWER };
void buttonsBegin();
Press buttonPoll(Button &which);       // which button the press came from
void buttonsSwallow(bool hold = true);   // the press going on now does nothing more; hold: nor its sleep (after Done)
bool buttonsHeld();                     // a side button is down now (debounced by buttonPoll)
extern uint32_t wakeWhy;                // the last wake's cause (esp_sleep_wakeup_cause_t)
uint32_t boardWakes();                 // wakes from deep sleep since power-on
uint32_t buttonsBothMs();               // both side buttons held together: for how long (0: not, or settings already opened)
uint32_t buttonsHeldMs();               // one side button held: for how long (0: none, both, or its hold already used)
bool boardWokeByKey();                  // this start was a side button waking it from deep sleep
void screenBright(uint8_t level);       // 0-255, kept for the next wake
void screenDim(bool half);              // low battery: half of that level
void screenIdleDim(bool on);            // v1.26: a minute untouched, a quarter of it; a touch brings it back
void screenOn(bool on);
void screenFace(uint8_t level);         // the always-on face: panel on at this brightness (screenBright's level kept)                 // AMOLED panel on/off (off is the idle saver)
void screenRamp(uint8_t level);         // start-up: brightness up in steps, never one current step
bool sleepKeyDown();                    // BOOT, the small key that sleeps and switches off, is held now
bool boardSleep(uint32_t wakeAfterS = 0);   // deep sleep until BOOT or PWR (or test timer); false: keys never settled
bool boardOff();                        // fallback off (no power chip): deep sleep, a 2 s hold ends it
