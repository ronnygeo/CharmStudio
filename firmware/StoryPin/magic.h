// Everyday magic (CONTRACTS §2d), drawn over the clip with the tapfx kit: secret spots, drifting wisps, a shake
// storm (QMI8658) and a glitter trail under a dragging finger. Nothing stored but a few small sounds.
#pragma once
#include <ArduinoJson.h>

void magicBegin();                              // the IMU on the shared I2C bus; false-safe (no IMU: no shake)
void magicLoop(bool scene);                     // every loop pass: scene = a picture with magic on show
bool magicTap(int16_t x, int16_t y, JsonArray spots);   // true when the tap was a wisp or a spot (not a find tap)
void magicDraw(uint16_t *fb, int w, int h);     // spvShow, after tapfx
void magicLog();
void magicTestShake();                          // tests ("Mshake"): a shake a game sees too
bool magicHoldOk();                             // still for 1 s and no voice or effect playing: a key hold counts
uint32_t magicMovedAt();                        // when it last moved more than handling (millis; 0: never)
uint32_t magicShakes();                         // games: shakes seen so far (a count; compare with the last)
bool magicTilt(float &x, float &y);             // games: the tilt in g (x: toward the right edge); keeps the IMU awake; false: none
void magicSleep();                              // before deep sleep: accelerometer and gyro off                               // "S" over USB: the IMU and where the wisps are
