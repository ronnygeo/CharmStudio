// Farm jobs (CONTRACTS §2l): a place with a "chore" has a job that comes back on a timer. Ready: tap, shake or
// rub `need` times, then its next surprise plays and the job rests for `every` minutes. State lives in NVS.
#pragma once
#include <Arduino.h>

bool choreAny();                                // the story has jobs somewhere: finishing the day leads to the home world
bool choreAt(int place);                       // that place has a job
bool choreReady(int place);                    // and it is waiting to be done
const char *choreWords(int place);             // the rest line while it rests, else nullptr (the place's own words)
const char *choreVoice(int place);
bool choreTap(int16_t x, int16_t y);           // homeTap: true when the tap belonged to the job
void choreMove(const char *how);               // magic.cpp: "shake" or "rub" happened
bool choreWhole();                              // alive.cpp: no stepped video here, or its first move has not come yet
int choreStart(int place);                     // enterPlace: the first frame of a stepped job's video (§2v)
int choreFrame(int f, int n);                  // stageFrame: the frame after f in a stepped job's video; -1: not one
int choreHearts();                             // pets.cpp: how far today's job has come, 0 to 3 (3 while it rests)
bool choreBack(int16_t x, int16_t y);          // homeTap: the tap was on the way-back button
void choreFlash(int x0, int y0, int x1, int y1);   // homeTap: light that tile (400 ms) and click
bool choreGame(int place);                     // §2aa: that place's job is a game this firmware has
void choreGameDone(int place);                 // games.cpp: the round ended; the job is done
bool choreAfter();                             // endReact: true when it started the all-done surprise
void choreDraw(uint16_t *fb, int w, int h);    // spvShow: a pulsing ring on every station with a job waiting
void guideDraw(uint16_t *fb, int w, int h);    // spvShow: sparkles that act out the move the scene wants (§2p)
void choreReset();                             // tests ("Gchore"): every job ready again
