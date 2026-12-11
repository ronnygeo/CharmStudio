// REF: CONTRACTS §2n (v1.24) — five more ways to find (2026-11-30): trace (a finger
// joins the stars), tilt (lean the charm to roll a light home), rhythm (tap a beat back), blow (breathe on the
// charm) and choice (pick one of two spots; both are right). Taps always do it too, so a child is never stuck.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

bool findMoreKind(const char *how);               // one of the five
bool findMoreTap(int16_t x, int16_t y);           // stage.cpp huntTap: true when the find on show took the tap
void findMoreLoop();                              // findLoop: drags, the tilt, the beat's clock, the breath
void findMoreDraw(uint16_t *fb, int w, int h);    // findApply: the stars, the light, the rings, the hints
void findMoreReset();                             // findReset: a new page or scene (the mic goes off)
int findChoice();                                 // a choice find: the spot picked, 0 or 1; -1 none yet

// findbeat.cpp: rhythm and blow, for findmore.cpp
void beatSetup(JsonArray beats, int16_t x, int16_t y);
bool beatLoop(uint32_t armAt);                    // true: the beat was tapped back (or the third try)
void beatTap(int16_t x, int16_t y);
void beatDraw();
void blowReset();                                 // a new blow find: the ring empty
void blowStart();
void blowStop();
bool blowLoop();                                  // true: the breath filled the ring
void blowTap();                                   // a tap fills a third
void blowDraw(int16_t x, int16_t y);
float blowLevel();                                // the breath now over the room, 0..1 (Wish Breeze)
