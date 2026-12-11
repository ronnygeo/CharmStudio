// REF: CONTRACTS §2v `step_fx` — a step's own little show over the picture: biscuits for crunch, hearts for pant,
// a ball for fetch, flour for whisk, a star cookie for cut. Drawn into the frame like tapfx; nothing stored.
#pragma once
#include <Arduino.h>

void stepfxStart(const char *name, int16_t x, int16_t y);   // x, y: where it happens (the pet's mouth, the bowl), charm px
bool stepfxActive();
void stepfxDraw(uint16_t *fb, int w, int h);                // spvShow, after tapfx; runs on over the next picture too
