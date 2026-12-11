// Living photos (CONTRACTS §2t): a still place with "alive" breathes. The charm redraws its one picture every
// frame with a slow camera drift, the animal's body rising and falling, and a little air (pollen, dust, water
// glints, bubbles, a glow). All from the single stored photo: nothing more on the charm.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

void aliveSet(JsonObject a);                    // home.cpp enterPlace: this place's "alive" (null = none)
bool aliveApply(uint16_t *fb, const uint16_t *src, int w, int h);   // spvShow, the still path: false = copy it plain
void aliveDraw(uint16_t *fb, int w, int h);     // spvShow, with the overlays: the air
bool aliveWhere(int &x, int &y, int &ry);       // pets.cpp: the animal's middle and half height, in picture pixels
