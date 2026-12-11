// Pets (CONTRACTS §2w): every animal with a job is a pet. Its mood is how long since it was cared for: three
// hearts just after, fewer as it waits, sad after a day and a half alone. A pet may grow: a chain of places, one
// per stage, and every way into an outgrown stage leads to the one it is at now. Nothing new is stored but counts.
#pragma once
#include <Arduino.h>

int petGo(const char *id);                     // the place a zone's `go` leads to today: placeFind, then its stage
int petMood(int place);                        // 3 happy, 2 waiting, 1 waited long, 0 sad; -1: no job here
int petWorst(int place);                       // the lowest mood here or one step below (a map's badge); -1: none
bool petLive(int place);                       // not a stage it has outgrown, nor one it has not reached
void petCared(int place);                      // chores.cpp finish(): counts the day towards growing
const char *petGrew(int place);                // enterPlace: the line when it arrives at a new stage, once; else nullptr
const char *petCall(int place);                // enterPlace, a map: the line of the pet that needs care most
const char *petLineVoice();                    // the voice of the line petGrew or petCall just gave
const char *petLineSound();                    // and a sound before it (it grew)
int petDaysOpen(int place);                    // §2aa: the days a game has been open (0 on the day it opened)
bool petLocked(int place);                     // §2y: a new arrival that has not come yet
bool petLockedTap(int place);                  // homeTap: true when the way in is shut (and its line was said)
const char *petNews(int place);                // enterPlace, a map: the line for an arrival not yet announced
void petCrate(int x0, int y0, int x1, int y1, int place);   // choreDraw: a shut tile, with how close it is
bool petIsNew(int place);                      // arrived and not visited yet: its tile sparkles
void petTint(uint16_t *fb, int w, int h);      // spvShow: a sad pet's picture loses its colour
void petDraw(uint16_t *fb, int w, int h);      // spvShow: the hearts, and a rain cloud over a sad pet
void petBadge(int x, int y, int mood);         // choreDraw: a small heart or cloud on a map tile
void petTest(const char *what);                // tests: "sad", "grow", "new" (day one), "star" (one more job counted)
