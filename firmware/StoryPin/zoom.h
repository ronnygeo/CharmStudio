// A closer look (CONTRACTS §2o): in an enclosure, hold a finger still on the picture to zoom in 2x on that spot;
// drag to look around; a quick tap zooms back out. Drawn from the frame already decoded: nothing stored.
#pragma once
#include <Arduino.h>

void zoomLoop();                                // every loop pass: reads the finger, starts, pans and ends a zoom
bool zoomActive();                              // true while zoomed: taps and rubs belong to the zoom
void zoomApply(uint16_t *fb, int w, int h);     // spvShow, before the overlays: the frame, magnified in place
