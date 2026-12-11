// Unpacking off the audio path: the sound task asks for a file and keeps playing what it has while a low-priority
// task inflates it (unpack.h), then swaps it in. Slot 0: the next music track (slot 1 spare: voice lines open directly, see sound.cpp).
#pragma once
#include "unpack.h"

void loaderBegin();
void loaderAsk(int slot, const char *path);              // replaces whatever that slot was asked for
int loaderTake(int slot, const char *path, Src &out);    // 1: ready, out owns it; 0: not yet; -1: failed or not asked
