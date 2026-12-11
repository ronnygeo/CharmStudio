// SPV: the story's picture clips, written by the core (apps/core/src/31-media.js). SPV2 (v1.22): frame 0 a JPEG, later frames a JPEG
// or "T" u8 cols u16 count, u16 tiles[count], then a JPEG atlas of those 16-px tiles (apps/core/src/31-media.js).
// "SPV1" u16 w u16 h u16 fps u16 flags u32 n (flags bit 0: play forwards then backwards, a seamless loop from any clip), then u32 offsets[n+1] from the file start, then baseline JPEGs.
#pragma once
#include <FS.h>
#include "unpack.h"

struct Spv {
  Src src;                                // plain or packed (unpack.h)
  uint16_t w = 0, h = 0, fps = 8;
  uint32_t n = 0;
  uint32_t *off = nullptr;
  struct Stat { uint32_t n = 0, lo = UINT32_MAX, hi = 0; uint64_t sum = 0;
                void add(uint32_t us) { n++; sum += us; lo = min(lo, us); hi = max(hi, us); } } dec, draw, gap;   // gap: from one frame's end to the next one's start
  uint32_t lastEnd = 0, firstAt = 0;
  bool pong = false;                      // REF: CONTRACTS §2u — forwards then backwards
  uint32_t loop() const { return pong && n > 2 ? 2 * n - 2 : n; }   // frames in one turn of the loop
  bool stillReady = false;                // a one-frame clip: decoded once, kept in the still buffer
  bool keyed = false, keyReady = false;   // SPV2: frames are tiles over frame 0, the key (CONTRACTS v1.22)
};

bool spvBegin();                          // the PSRAM frame and JPEG buffers; false without PSRAM
bool spvOpen(Spv &s, const char *path);   // false (and closed) on any bad header
void spvClose(Spv &s);
bool spvShow(Spv &s, uint32_t i);
uint16_t *spvCanvas();                   // games.cpp: the frame buffer itself (466 wide; the band is its top 284 rows)
void spvShot(int rows = 284);           // tests: the top `rows` of the frame over USB, half size (a game: all 466)
bool spvFull();
void spvForget(int y0, int y1);         // rows drawn on the screen outside a frame: push them whole next frame
bool spvHandover();                       // a band clip follows a full one and its first frame is not up yet
void spvHandoverDone();
void spvSign(uint16_t *img, int x, int y, int w, int h);   // §2i: blit img at x,y after each frame; nullptr = none
bool jpegLoad(const char *path, uint16_t *out, int w, int h);   // a still JPEG into out; false when missing or bad                           // a full-screen clip (h 466) is open: the words box stays away         // decode frame i and draw it at the top of the screen
