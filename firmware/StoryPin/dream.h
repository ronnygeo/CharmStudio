// The dream spiral (CONTRACTS §2q): each time the scene changes, a soft spiral turns over the new picture and
// fades in under a second, as if it were the elf's dream. Drawn by the charm: nothing stored.
#pragma once
#include <Arduino.h>

void dreamStart(const char *path);              // stage.cpp playClip: a new clip is starting
void dreamApply(uint16_t *fb, int w, int h);    // spvShow, before the overlays
