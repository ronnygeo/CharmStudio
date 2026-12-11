// THE CHARM HARDWARE CONTRACT (v1). Everything the engine needs from a board, and nothing else.
// src/boards/waveshare_amoled_175c/ implements every function here. The engine never touches a pin.
// REF: docs/HARDWARE-CONTRACT.md — what each call promises.
#pragma once
#include <Arduino.h>
#include <Arduino_GFX_Library.h>

#define CHARM_HAL_VERSION 1
// The Charm screen. Stories, games and menus are drawn in these coordinates.
static const int CHARM_W = 466, CHARM_H = 466;

// What this board really has. The engine turns off the feature, never the story, when one is false.
struct HalCaps {
  const char *name;
  bool touch, motion, microphone, speaker, battery;
};
const HalCaps &halCaps();

// ---- 1. Start ----------------------------------------------------------------
void halBegin();                          // shared buses; the first call of every start
void halDiag(Print &out);                 // board facts for the USB "S" command
bool halCommand(const String &line);      // board-only USB test commands; true: it was one

// ---- 2. Screen ---------------------------------------------------------------
Arduino_GFX *halScreen();                 // the CHARM_W x CHARM_H drawing surface (never nullptr)
bool halScreenBegin();                    // powers and starts the panel, brightness 0
void halScreenBrightness(uint8_t level);  // 0-255
void halScreenPower(bool on);
void halScreenSleep();                    // black, off, and held that way through deep sleep

// ---- 3. Touch (logical coordinates) ------------------------------------------
bool halTouchBegin();
int halTouchRead(int16_t *x, int16_t *y, int max);   // fingers down right now (may block briefly)
void halTouchSleep();

// ---- 4. Keys: SMALL is "back / settings / sleep", BIG is the magic button -----
enum HalKey : uint8_t { HAL_KEY_SMALL, HAL_KEY_BIG };
void halKeysBegin();
bool halKeyDown(HalKey key);              // the raw level now; the engine debounces
// A second, more trustworthy source of presses (a power chip). Bit 0: let go, bit 1: pressed; -1: none.
int halKeyEdges(HalKey key);

// ---- 5. Deep sleep -----------------------------------------------------------
enum HalWake : uint8_t { HAL_WAKE_COLD, HAL_WAKE_SMALL_KEY, HAL_WAKE_BIG_KEY, HAL_WAKE_TIMER };
HalWake halWakeCause();
bool halWakeIsSpurious();                 // a wake the board arranged only to look again: sleep at once
void halSleepHold();                      // outputs that must stay off while asleep (the speaker amp)
const char *halArmWake();                 // arm the keys (and any timer the board needs); says what was armed

// ---- 6. Motion (acceleration in g) -------------------------------------------
bool halMotionBegin();
void halMotionOn(bool on);
bool halMotionRead(float &x, float &y, float &z);
void halMotionRestart();                  // a frozen sensor: off, set up again, on
void halMotionSleep();

// ---- 7. Sound: signed 16-bit interleaved stereo ------------------------------
bool halAudioBegin(uint32_t rate);
size_t halAudioWrite(const void *data, size_t bytes);   // blocks while the output buffer is full
size_t halAudioRead(void *data, size_t bytes);          // microphone frames, at the same rate
void halAudioAmp(bool on);
bool halAudioAmpOn();
void halAudioVolume(int percent);                       // 0-100
bool halMicOn(uint8_t gain = 10);
void halMicOff();
// Set while a multi-step job holds a bus the touch and motion tasks share; their reads wait.
extern volatile bool i2cHold;

// ---- 8. Power ----------------------------------------------------------------
enum PowerLevel { POWER_OK, POWER_LOW, POWER_EMPTY };    // LOW: under 20 % on battery; EMPTY: 3 % or less
bool halPowerBegin();
bool halPowerReady();
void halPowerStartLine(const char *reset, const char *wake);   // log why the board started
bool halPowerStartedByCharger();          // switched off by hand, then started by the charger alone
bool halPowerTooLowToStart();
bool halPowerSafeForFirmware();           // true only when an update cannot lose power half way
void halBattery(int &percent, bool &usb); // percent -1: unknown
void halPowerRead(int &percent, bool &usb, bool &charging);
PowerLevel halPowerPoll(bool awake);      // call every loop; rate-limits itself
void halPowerStats(int &millivolts, int &charge, int &celsius);   // charge: 0 idle, 1 charging, 2 full
void halPowerLog();
void halPowerFake(int percent);           // tests: report this level on battery; -1: the real one
void halPowerOff();                       // all rails off
bool halPowerUsbNow();                    // USB power present, read now
