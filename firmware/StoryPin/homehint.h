// REF: CONTRACTS §2r — home hints (v1.20): on the home picture, a bouncing arrow and a spreading ring take turns on
// the elf and the workshop, and the big star glows while today's story waits. Drawn live, nothing stored.
#pragma once
#include <Arduino.h>

void homeHintDraw(uint16_t *fb, int w, int h);   // guideDraw, on the home picture
bool homeStarHit(int16_t x, int16_t y);          // homeTap: the tap was on the big star and a story is there to open
