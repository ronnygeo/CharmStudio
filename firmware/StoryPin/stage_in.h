// Stage internals shared by stage.cpp and stagemove.cpp only: nothing else includes this.
#pragma once
#include <ArduinoJson.h>
#include "stage.h"

static const int16_t BAND_Y = 284;   // the words band starts here
extern int taps, tried;               // the find's taps so far; taps that stood in for another move
extern bool replay;                   // a second look at the find: no words read again
JsonObject ch();                      // the chapter on show
int huntPages();                      // pages in the act (or scene) on show
JsonObject findNow();                 // the find on show
void enter(Mode m);
void endReact();
