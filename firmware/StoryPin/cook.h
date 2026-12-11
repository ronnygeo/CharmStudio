// REF: CONTRACTS §2ab — the cooking class: a recipe a day, cooked one hands-on step at a time on the whole round
// screen (a calm game: no clock, no score). The story gives each recipe a line per step; the charm draws it all.
#pragma once
#include <Arduino.h>
bool cookJob(int place);                         // that place's job is the cooking class
bool cookDoneToday();                            // today's recipe is cooked
const char *cookLine(int place, bool voice);     // the card's line: today's recipe, or once cooked its served line
void cookPick(int k);                            // tests ("Qcook N"): recipe N from now on; -1: the day's own
