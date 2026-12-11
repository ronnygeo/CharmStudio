// REF: CONTRACTS §2aa — games. A place whose job is `how: game` runs one of the games built into the firmware:
// drawn by code over the whole round screen (no words band while one runs), no pictures or sounds stored.
// THE RULES (a child plays these): no "game over", nothing is hurt or broken, a miss costs nothing but the point.
#pragma once
#include <Arduino.h>

static const int G_W = 466, G_H = 466;            // the whole round screen: centre (233, 233), radius 233
struct GameIn { bool down; int16_t x, y; float dt; uint32_t ms; };   // the finger now, the step in seconds, ms into the round
struct GameDef {
  const char *id;
  uint16_t secs;                                  // the round's length; 0: the game says when it is over
  uint16_t sky, ground;                           // the backdrop's colours (RGB565)
  void (*begin)();
  void (*step)(const GameIn &in);
  void (*draw)();
  void (*tap)(int16_t x, int16_t y);              // nullptr: this game has no taps
  int (*score)();
  bool (*over)();                                 // nullptr: only the clock ends it
  int (*rival)();                                 // elf mode (v1.21): the elf's score; nullptr: a game for one
  void (*end)();                                  // v1.24: the round is over or left (a mic off); nullptr: nothing to do
  bool calm;                                      // v1.25: no demo, no 3-2-1, no score: it ends when over() says (cooking)
};

// Elf mode: a gold star (the player) or the elf's face (pip), glowing when it is that one's turn, and a score at nx,ny.
void gDuoBadge(int x, int y, bool pip, bool glow, int n, int r, int nx, int ny, int ns);
static const uint32_t DEMO_P = 2600;               // one loop of a game's demo, ms
bool gDemo(const char *id, uint32_t ms);          // game_demo.cpp: draw that game's demo at ms; false: it has none
bool gameKnown(const char *id);                   // this firmware has that game
bool gameOn();
int gamePlace();                                  // the place the game on show was started from
bool gameStart(int place, const char *id);        // chores.cpp: a tap on the game's card
void gameStop();                                  // out with no score: the way back, a side button, settings
void gameFrame();                                 // stageFrame, in place of the clip while a game is on
void gameTap(int16_t x, int16_t y);
void gameFake(int16_t x, int16_t y);              // tests ("Qfinger x,y"): a finger held there; x < 0: lifted

// The kit the games draw with (into the band; clipped).
void gBall(int cx, int cy, int r, uint16_t c);    // a solid disc with a soft edge
void gBar(int x, int y, int w, int h, uint16_t c, int a = 255);   // a rounded bar
void gNum(int cx, int y, int n, int s, uint16_t c);               // digits, centred on cx; s: pixels per dot
bool gInside(float x, float y, float margin);     // inside the round screen by that much
int gGround(int x);                               // the top of the snow at the bottom of the screen, on column x
void gSpan(int y, int margin, int &x0, int &x1);  // the round screen's left and right edge on row y
void gStill(void (*paint)(int), int k, bool whole);   // paint fixed things into the backdrop (whole: on a fresh one)
float gRand();                                    // 0..1
float gLuck();                                    // v1.26: this round's luck, 0.6..1.6 (bonuses come more or less often)
bool gLucky(float p);                             // a bonus now? chance p, times this round's luck
float gSlide(const GameIn &in, float now, bool *lost = nullptr);   // a cushion's next x, gliding to the finger; lost: no finger for 0.4 s
float gAssist(float now, float to, float dt);      // a slow, capped drift toward `to` (160 px/s): the help while the finger is lost
extern bool gHelp;                                // Settings > More > Game help (v1.26, default off): gAssist and rally's pull
void gBlip(int hz, int ms);
int gPenta(int k);                                // a five-note scale up from C5 (k 0..9): a streak climbs it, never a sour note
void gPop(int x, int y, int n, uint32_t age, uint16_t c);   // a hit's answer for 450 ms: sparkles fly out, +n rises (n 0: none)
// The look of the day (game_look.cpp): 0..3, by the days the game has been open; each game adds one new thing per look.
int gLook();
void gLookSet(int k);                             // tests ("Qlook N"); -1: the day's own again
int gameLookFor(int place);                       // chores.cpp: which "looks" line the card says today (0: its own words)
void gLookStart(int place);                       // games.cpp, before the backdrop
void gLookSky();                                  // games.cpp: the sky of the day, into the backdrop
uint16_t gRainbow(int k);                         // six bright colours, in turn
void gHeart(int cx, int cy, int r, uint16_t c);
void gPresent(int cx, int cy, int r, uint16_t box, uint16_t ribbon);
