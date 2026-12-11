// The ES8311 codec to the onboard speaker, 16 kHz mono from the file system: .wav (the music box) and .spa
// (narration, music; IMA ADPCM). Two channels on one task: the sound, and the scene's music looping under it.
#pragma once
#include <stddef.h>
#include <stdint.h>

bool soundBegin();                  // false leaves the story silent, never stopped
void soundPlay(const char *path);   // starts a .wav or .spa now, cutting off what was playing
void soundStop();                   // silence now, amp off (before sleep)
void soundVolume(int percent);      // 0-100, applied at once
void soundQueue(const char *path);  // plays after the current sound ends (the words after the music box)
void soundMusic(const char *path);  // the scene's loop ("" = none); the same track keeps playing, another crossfades
void soundMusicHold(bool hold);     // dark, settings, update: faded out; let go: starts again
void soundMusicOn(bool on);         // the Music setting (NVS kept by the caller)
bool soundMusicIsOn();
bool soundBusy();
void soundBlip(int hz, int ms);
bool soundBlipping();                // a blip is sounding (the breath mic ignores it)     // games: a short soft tone, mixed in at once (no file)
size_t soundMicRead(int16_t *mono, size_t n);   // §2j: the ES7210's two mics (I2S in), averaged; blocks for the samples
bool soundPlaying(const char *path, uint32_t &since);   // that file is on the sound channel now; since: millis() it began                   // the sound channel (voice, effect) is playing or has one waiting
