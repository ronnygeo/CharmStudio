// The stage: what is on the screen and how taps and buttons move through it, driven by story.h.
//   Hunt:  the scene loops; tap the words to turn the page; tap the picture find.taps times to find it.
//   Found: the find clip, with the chapter's sound the first time. Done: tap the picture to watch again.
//   Wait:  the home world (places, surprises) with the countdown, before any chapter is open.
//   Banner: the title card on power-on and every wake, held until a tap or press. React: a walk-in or surprise clip.
#pragma once
#include <Arduino.h>
#include "spv.h"
#include <ArduinoJson.h>

enum Mode { WAIT, HUNT, FOUND, DONE, BANNER, REACT };

extern Mode mode;
extern const char *clipPath;         // the clip on show and when it started (for `now`)
extern uint32_t clipAt;
void clipNote(const char *path);     // stageinfo.cpp: playClip records the clip for `now`
extern bool preview, dark, settings, updating;
extern bool tired;                   // the battery is at 15% or less: the banner asks to be charged
static const char *const TIRED_WORDS = "The star is tired. Please charge me!";
extern uint32_t lastTouch;
extern int volume, bright;

// stage.cpp: chapters, the banner, the frame clock
void openToday();                    // today's chapter, or the home world before any is open
void openChapter(int i);
void openChapterAt(int act);          // the same chapter at an act (acts.cpp)
void banner();
void endBanner();
void resume(Mode m);                 // back to a mode after something played over it
void stageTap(int16_t x, int16_t y);
JsonObject stageFind();              // the find on show (an act's or the chapter's)
bool stageWants(int &x, int &y, const char *&how);   // the move the scene asks for, and where (the guide)
void stageMove(const char *how);     // magic.cpp: a rub or a shake, for a find that asks for one (§2n)
void stageBack();                    // BOOT
void stageAction();                  // the power button: the picture's main action
void previewNext();
void stageFrame();                   // the next video frame when it is due (loop)
void stageRedraw();                  // after a parent screen closes
bool stageDayChanged();              // the local date moved on since the chapter was chosen
int stageChapter();                  // the chapter on show, else today's; -1 = none
const char *stageModeName();
const char *stageMusic();
JsonArray stageSpots();              // the secret spots of the scene on show (§2d)            // the scene's music track ("" = none), nullptr = keep (a surprise)
void say(const char *t, int page = 0, int pages = 1);

// shared with home.cpp
extern Spv clip;
extern uint32_t frame, nextAt;
extern int page, place, pending, cur, sleeps;
extern bool reactResume, storyReady;
extern Mode back;
extern String capText;
bool playClip(const char *path);
void showPage(bool speak = true);
void narrate(bool after = false);
void playFallback();
void homePrefetch();                 // home.cpp: unpack the clips this place's zones lead to
void seamStart(const char *what);
void seamLog();
void stageHandover(bool pageComing);                // stageinfo.cpp: the band at a full-to-band clip's first frame
void stageHandoverWords(const char *w);   // the words for that band (a walk off the countdown page)                      // stageinfo.cpp: log and clear the seam on a first frame
void stageAfterFirstFrame(void (*f)());   // run once the next clip's first frame is on screen
bool homeWalkDue();                  // home.cpp: start a phased walk when the loop reaches its frame (§2k)    // time from now to the next clip's first frame on screen ([seam])                 // the home scene is missing: a chapter's scene instead

// home.cpp: the home world
void enterPlace(int i, bool quiet = false);
void homeTap(int16_t x, int16_t y);
bool startFx(const char *id, bool overChapter);   // false when the surprise or its clip is missing
void homeHear();                       // the words tapped: the last line read aloud again
bool fxSay(const char *id);          // §2v: a surprise's words and sounds over the picture already there
void placeSay(const char *words, const char *sound, const char *voice);   // a line in a place, with a sound first
void homeAction();
