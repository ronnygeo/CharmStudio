#include "unpack.h"
#include <LittleFS.h>
#include <esp_heap_caps.h>
#include "sound.h"
#include "miniz.h"

// GOT: the ROM's tinfl_decompress_mem_to_mem keeps its ~11 KB decompressor on the stack and overflowed the
// sound task; the decompressor goes on the heap and tinfl_decompress runs once over the whole buffer.
static size_t inflateAll(uint8_t *out, size_t outLen, const uint8_t *in, size_t inLen) {
  tinfl_decompressor *d = (tinfl_decompressor *)heap_caps_malloc(sizeof(tinfl_decompressor), MALLOC_CAP_SPIRAM);
  if (!d) return 0;
  tinfl_init(d);
  size_t inN = inLen, outN = outLen;
  tinfl_status st = tinfl_decompress(d, in, &inN, out, out, &outN, TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF);
  free(d);
  return st == TINFL_STATUS_DONE ? outN : 0;
}

struct Ready { char path[48]; uint8_t *mem; uint32_t len; volatile uint8_t st; };   // st: 0 empty, 1 asked, 2 ready
static const int NP = 16;                      // zones' walk-ins (4 phases each), their places, sounds and voices
static Ready store[NP];
static portMUX_TYPE pmux = portMUX_INITIALIZER_UNLOCKED;
static TaskHandle_t ptask = nullptr;
bool prefetchOn = true;
static volatile bool urgentList = false;          // the next place's own files: loaded even while a sound plays

static bool take(const char *path, uint8_t *&mem, uint32_t &len) {
  bool got = false;
  portENTER_CRITICAL(&pmux);
  for (Ready &r : store) if (r.st == 2 && !strcmp(r.path, path)) { mem = r.mem; len = r.len; r.mem = nullptr; r.st = 0; got = true; break; }
  portEXIT_CRITICAL(&pmux);
  return got;
}

static void prefetchTask(void *) {
  for (;;) {
    ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(500));
    for (int i = 0; i < NP; i++) {
      char path[48];
      portENTER_CRITICAL(&pmux);
      bool go = store[i].st == 1;
      if (go) strlcpy(path, store[i].path, sizeof path);
      portEXIT_CRITICAL(&pmux);
      if (!go) continue;
      // WHY: never read or inflate while a place's sound or voice plays, nor in the 0.5 s after it.
      static uint32_t quietSince = 0;
      for (;;) {
        if (urgentList) break;
        if (soundBusy()) quietSince = millis();
        else if (millis() - quietSince >= 500) break;
        vTaskDelay(pdMS_TO_TICKS(20));
      }
      if (ESP.getFreePsram() < 2500000) { portENTER_CRITICAL(&pmux); store[i].st = 0; portEXIT_CRITICAL(&pmux); continue; }   // keep room
      Src s;
      bool ok = s.open(path);
      uint32_t len = 0;
      uint8_t *mem = nullptr;
      if (ok && s.mem) { mem = s.mem; len = s.len; s.release(); }
      else if (ok) {                                  // a plain file: read it whole too
        len = s.len;
        mem = (uint8_t *)heap_caps_malloc(len, MALLOC_CAP_SPIRAM);
        if (!mem || s.read(mem, len) != (int)len) { free(mem); mem = nullptr; }
        s.close();
      }
      portENTER_CRITICAL(&pmux);
      bool keep = store[i].st == 1 && !strcmp(store[i].path, path);
      if (keep && mem) { store[i].mem = mem; store[i].len = len; store[i].st = 2; mem = nullptr; }
      else if (keep) store[i].st = 0;
      portEXIT_CRITICAL(&pmux);
      free(mem);
    }
  }
}

void unpackPrefetch(const char *const *paths, int n, bool urgent) {
  if (!prefetchOn) n = 0;
  urgentList = urgent;
  uint8_t *drop[NP];
  int nd = 0;
  portENTER_CRITICAL(&pmux);
  for (Ready &r : store) {                         // keep what is still wanted
    bool want = false;
    for (int k = 0; k < n; k++) if (r.st && !strcmp(r.path, paths[k])) want = true;
    if (!want && r.st) { if (r.mem) drop[nd++] = r.mem; r.mem = nullptr; r.st = 0; }
  }
  for (int k = 0; k < n; k++) {
    bool have = false;
    for (Ready &r : store) if (r.st && !strcmp(r.path, paths[k])) have = true;
    if (have) continue;
    for (Ready &r : store) if (!r.st) { strlcpy(r.path, paths[k], sizeof r.path); r.st = 1; break; }
  }
  portEXIT_CRITICAL(&pmux);
  for (int i = 0; i < nd; i++) free(drop[i]);
  if (!ptask) xTaskCreatePinnedToCore(prefetchTask, "prefetch", 4096, nullptr, 1, &ptask, 0);
  xTaskNotifyGive(ptask);
}

struct Pinned { const char *path; uint8_t *mem; uint32_t len; };
static Pinned pinned[12];
static int npin = 0;

// Small sounds used everywhere (taps, chime, pop): unpacked once at start and kept; each open gets a copy.
void unpackPin(const char *path) {
  if (npin >= 12 || !LittleFS.exists(path)) return;
  Src s;
  if (!s.open(path)) return;
  uint32_t len = s.len;
  uint8_t *m = s.mem;
  if (m) s.release();
  else { m = (uint8_t *)heap_caps_malloc(len, MALLOC_CAP_SPIRAM); if (!m || s.read(m, len) != (int)len) { free(m); return; } s.close(); }
  pinned[npin++] = { strdup(path), m, len };
}

bool Src::open(const char *path) {
  close();
  for (int i = 0; i < npin; i++)
    if (!strcmp(pinned[i].path, path) && (mem = (uint8_t *)heap_caps_malloc(pinned[i].len, MALLOC_CAP_SPIRAM))) {
      memcpy(mem, pinned[i].mem, pinned[i].len); len = pinned[i].len; pos = 0; return true;
    }
  if (take(path, mem, len)) { pos = 0; return true; }   // unpacked ahead of time
  f = LittleFS.open(path, "r");
  if (!f) return false;
  uint8_t hd[8];
  if (f.read(hd, 8) != 8 || memcmp(hd, "EQZ1", 4)) { f.seek(0); len = f.size(); pos = 0; return true; }   // plain
  uint32_t t0 = millis(), out = hd[4] | hd[5] << 8 | hd[6] << 16 | (uint32_t)hd[7] << 24, in = f.size() - 8;
  uint8_t *packed = (uint8_t *)heap_caps_malloc(in, MALLOC_CAP_SPIRAM);
  mem = out && out < 16u << 20 ? (uint8_t *)heap_caps_malloc(out, MALLOC_CAP_SPIRAM) : nullptr;
  bool ok = packed && mem && f.read(packed, in) == (int)in;
  size_t got = ok ? inflateAll(mem, out, packed, in) : 0;
  free(packed);
  f.close();
  ok = ok && got == out;
  Serial.printf("StoryPin: [unpack] path=%s in=%u out=%u ms=%u%s\n", path, (unsigned)in, (unsigned)out, (unsigned)(millis() - t0),
                ok ? "" : packed == nullptr || mem == nullptr ? " ok=no psram" : " ok=no inflate");
  if (!ok) { free(mem); mem = nullptr; return false; }
  len = out; pos = 0;
  return true;
}

int Src::read(uint8_t *buf, int n) {
  if (!mem) return f ? f.read(buf, n) : 0;
  n = min((uint32_t)n, len - min(pos, len));
  memcpy(buf, mem + pos, n);
  pos += n;
  return n;
}

bool Src::seek(uint32_t p) {
  if (!mem) return f && f.seek(p);
  if (p > len) return false;
  pos = p;
  return true;
}

const uint8_t *Src::at(uint32_t p, uint32_t n) const { return mem && p + n <= len ? mem + p : nullptr; }

void Src::close() { if (f) f.close(); f = File(); free(mem); mem = nullptr; len = pos = 0; }

void Src::release() { f = File(); mem = nullptr; len = pos = 0; }
