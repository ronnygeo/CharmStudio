// Tap feedback (CONTRACTS §2c): drawn into the picture band's frame buffer before it is pushed, so it never
// flickers; nothing stored. RING: hunt tap 1; BURST: later middle taps (step grows); RIPPLE: any other tap.
#pragma once
#include <Arduino.h>

enum TapFx { TAPFX_RING, TAPFX_BURST, TAPFX_RIPPLE };
void tapfxStart(TapFx kind, int step, int16_t x, int16_t y, int16_t fx = -1, int16_t fy = -1);   // fx,fy: the find point
bool tapfxActive();
void tapfxHold(int16_t x, int16_t y);
void tapfxMeter(int16_t x, int16_t y, float level);   // §2j: sparkles that grow with the mic (0..1); level < 0 = off   // a gentle steady glow there (a held found frame); -1 = off
void tapfxDraw(uint16_t *fb, int w, int h);   // spvShow, after the decode and before the push

// The drawing kit, shared with magic.cpp: blended into the frame set by fxTarget (RGB565, clipped to it).
void fxTarget(uint16_t *fb, int w, int h);
void fxBlend(int x, int y, uint16_t c, int a);           // a: 0-255
void fxTrack(int16_t *lo, int16_t *hi);                  // games: note the x-range drawn in each 16-row strip (nullptr: off)
void fxDisc(int cx, int cy, int rad, uint16_t c, int a); // soft-edged
void fxRing(int cx, int cy, int rad, uint16_t c, int a);
void fxStar(int cx, int cy, int s, uint16_t c, int a);   // a small four-point sparkle
bool fxPale(int x, int y);                     // the picture is bright here: sparkles go deep gold, not white
