// The story as data: /story.json (apps/CONTRACTS.md §2), held in PSRAM, plus what the child has done
// (found, unlocked, heard) in NVS. Chapters, places, surprises, the banner and the countdown all come from it.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

struct Zone {
  int16_t x0, y0, x1, y1;   // in the 466-px picture of the place
  const char *go;           // a place id, or nullptr
  JsonArray fx;             // surprise ids, played one per tap in turn
  uint8_t next;
};
struct Place {
  const char *id, *clip, *words, *voice, *walk, *sound, *music;   // walk: walk-in clip; sound: on entering (§2a); music: §2b
  int8_t parent;            // set when walked into; -1 for the home scene
  JsonArray spots;          // §2d secret spots: {x, y, fx, sound} in 240-px space
  JsonArray walks;          // §2k phased walk-ins: {clip, at, lands}
  Zone z[6];
  uint8_t nz;
};

bool storyLoad();                         // false: no or bad /story.json
bool storyOk();
const char *storyTitle();
int storyChapters();
JsonObject storyChapter(int i);
int storyFindChapter(const char *id);     // -1 when there is no such chapter
const char *storyStr(JsonVariantConst v); // "" for a missing string

// Today's chapter: the last chapter, in list order, that is open; -1 = none yet (the home world).
int storyToday();
bool storyChapterOpen(int i);
void storyDate(char *out, size_t n);      // today's local date, YYYY-MM-DD ("" without a clock)
int storySleeps();                        // days until the countdown's chapter; 0 = no countdown
String storyCountdownWords(int sleeps);
String storyCountdownVoice(int sleeps);
String storyCountdownSign(int sleeps);    // §2i: the day's sign picture, "" when none
String storyCountdownScene(int sleeps);   // §2i: that day's full-screen still, "" when none
JsonArray storyCountdownSignAt();         // §2i: [x, y, w, h] of the sign in the scene   // "" when there is no narration for that count

// State kept across power-offs, per story title.
bool storyFound(int i);
void storySetFound(int i);
void storyUnfind(int i);                  // tests ("Gfresh"): that chapter is new again (not found, not heard)
void storyStartOver();                    // every story's progress goes; settings stay
void storyFromTheTop(bool walk = false);  // Gstart, Start over: all progress, act, pin and door day go, then a restart;
                                          // walk: the next open plays day 1 up to today's (walk.h retellToToday)
bool storyHeard(int i);
void storySetHeard(int i);
bool storyUnlock(const char *event);      // true when a chapter waits on that event
uint32_t storyNum(char tag, const char *a);   // a number kept per story (farm jobs, §2l); 0 when unset
void storySetNum(char tag, const char *a, uint32_t v);
void storyRemember(int i);                // the last chapter chosen with a clock (used when it has none)

// The home world and surprises.
int placeCount();
Place &placeAt(int i);
JsonObject storyPlaceObj(int i);          // the place as written in /story.json
int placeFind(const char *id);            // -1 when there is no such place
Zone *placeHit(int place, int x, int y);  // nullptr when the tap is on nothing
void placeDeal(int place);                // §2x: a deck's slots lead to its next hand
JsonObject storyFx(const char *id);       // null object when there is no such surprise
JsonObject storyBanner();
JsonObject storyDoor();                   // §2j: the door block, null when the story has none
JsonArray storyCues(const char *voice);   // §2g: [[ms, chars], …] for that voice, null when none
