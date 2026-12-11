#pragma once
#include <ArduinoJson.h>
#include "story.h"
// REF: CONTRACTS §2ad (v1.27) — a guest companion visits the home world on some days.
void guestLoad(Place &home, JsonObject p);   // story.cpp: the home place as loaded, and its "guest" in /story.json
void guestPick();                            // openToday: today's home, by the date (the same all day)
bool guestToday();                           // home.cpp: the guest is home today (no walk-in clips: they show the elf)
