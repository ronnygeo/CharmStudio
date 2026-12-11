// A clip or sound file, plain or packed (CONTRACTS §2f: "EQZ1", u32 LE length, raw deflate). A packed file is
// inflated whole into PSRAM on open with the S3 ROM's tinfl and read from memory; a plain one is read from flash.
#pragma once
#include <FS.h>

// Prefetch (stage.cpp): files likely to open next are unpacked into PSRAM by a background task; Src::open takes a
// ready copy at once instead of reading and inflating. A new list frees what is no longer on it.
void unpackPrefetch(const char *const *paths, int n, bool urgent = false);   // urgent: the place about to start
void unpackPin(const char *path);     // keep a small file unpacked for good (taps, chime, pop)
extern bool prefetchOn;               // USB "Xprefetch 0|1": off measures the plain path

struct Src {
  File f;
  uint8_t *mem = nullptr;             // the unpacked file, when it was packed
  uint32_t len = 0, pos = 0;
  bool open(const char *path);        // false: missing, unreadable, or failed to inflate (logged)
  int read(uint8_t *buf, int n);
  bool seek(uint32_t p);
  const uint8_t *at(uint32_t p, uint32_t n) const;   // in memory only: n bytes at p without a copy, else nullptr
  void close();                       // frees the unpacked copy
  void release();                     // forgets it without freeing (it was handed to a copy of this Src)
};
