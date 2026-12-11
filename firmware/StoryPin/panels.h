// The parent's screens: settings (hold a side button 1.5 s), update mode, and the Bluetooth pairing code.
#pragma once
#include <Arduino.h>

void openSettings();
void settingsTap(int16_t x, int16_t y);
void settingsMusic(bool on);             // Music on/off, saved (CONTRACTS §2b)
void settingsVolume(int v);              // 0-100, saved (the codec caps it, sound.cpp)
void openUpdate();                       // home Wi-Fi when set, else the direct link with its secrets on screen
void openLink(bool secrets);             // the direct link; secrets: shown on screen (else only sent to the app)
void closeUpdate();                      // Wi-Fi off, the story reloaded
void drawUpdate();
void updateTap(int16_t x, int16_t y);
void drawPairing(uint32_t code);
void goodNight(uint32_t wakeAfterS = 0, bool held = true);  // "Good night", deep sleep; held: a key's 3 s hold, which
                                                           // held on to 7 s switches off. Returns only if keys stay busy
