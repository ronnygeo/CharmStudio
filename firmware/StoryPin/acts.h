// A growing story (CONTRACTS §2e): a chapter's acts, each a scene with its own pages and find, played before
// the chapter's own scene; an act's find is revealed by the charm (a burst and /snd/shing.wav, no clip).
// The finale plays its finale_fx in turn after the find. Which act is kept for the day in NVS.
#pragma once
#include <ArduinoJson.h>

extern int act;                       // 0..actCount(); actCount(): the chapter's own scene
extern bool revealed;                 // the act's find is revealed; the next tap goes on
int actCount();
JsonObject actNow();                  // the act on show; null in the chapter's own scene
void actRestore();                    // openChapter: today's progress in this chapter
void actTestDone();                   // tests ("Gfound"): today's chapter found, every act done, as a real finish leaves it
void actNext(bool tapped = false);    // after a reveal: the next act; tapped: at once, over the voice
bool actBack();                       // page 0 of an act or of the scene: the previous act's last page
extern bool revealHold;
extern uint32_t revealAt;             // millis() at the reveal: its found clip plays out before a tap goes on
void actReveal(int16_t fx, int16_t fy);
void actVoice(char *out, size_t n, int k);   // the act's voice file for page k
bool finaleStart();                   // FOUND ended: true when a finale surprise started
bool finaleStep();                    // a finale surprise ended: true when the next one started
