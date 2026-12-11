#include "spv.h"
#include "findfx.h"
#include <LittleFS.h>
#include <JPEGDEC.h>
#include "board.h"
#include "tapfx.h"
#include "stepfx.h"
#include "alive.h"
#include "chores.h"
#include "pets.h"
#include "dream.h"
#include "zoom.h"
#include "magic.h"

static const int FB_W = 466, FB_H = 466;      // a band clip (h 284) fills the top; a full one (h 466, §2h) all of it
static bool full = false;                      // a full-screen clip is open: no words box (caption.cpp)
static const size_t JBUF = 200 * 1024;         // one JPEG frame; export frames are ~6-10 KB
static uint16_t *fb = nullptr;
static uint8_t *jbuf = nullptr;
static JPEGDEC jpeg;

static bool handover = false;                  // full -> band: the band waits for the band clip's first frame
bool spvFull() { return full; }
bool spvHandover() { return handover; }
void spvHandoverDone() { handover = false; }

static uint16_t *sign = nullptr;               // §2i: the countdown's sign, blitted after each frame decodes
static int sgx, sgy, sgw, sgh;
void spvSign(uint16_t *img, int x, int y, int w, int h) { sign = img; sgx = x; sgy = y; sgw = w; sgh = h; }

static uint16_t *still = nullptr;              // §2i: a one-frame clip with its sign, decoded once
static uint16_t *keyb = nullptr, *atl = nullptr; // SPV2: the key frame decoded, and one frame's tile atlas
static const int ATL_W = 512, ATL_H = 336, TL = 16;   // 32 tiles across; at most 70% of a full clip's tiles

static uint16_t *imgOut = nullptr;             // jpegLoad's target while it decodes
static int imgW = 0, imgH = 0;
static int onImage(JPEGDRAW *p) {
  int w = min(p->iWidthUsed > 0 ? p->iWidthUsed : p->iWidth, imgW - p->x), h = min(p->iHeight, imgH - p->y);
  for (int r = 0; r < h; r++) if (w > 0) memcpy(imgOut + (p->y + r) * imgW + p->x, p->pPixels + r * p->iWidth, w * 2);
  return 1;
}

// A still picture (the band, a sign), plain or packed, into out (w × h, RGB565); false: missing or bad.
bool jpegLoad(const char *path, uint16_t *out, int w, int h) {
  Src s;
  if (!out || !s.open(path) || s.len > JBUF) return false;
  int n = s.read(jbuf, s.len);
  s.close();
  imgOut = out; imgW = w; imgH = h;
  bool ok = n > 0 && jpeg.openRAM(jbuf, n, onImage);
  if (ok) { jpeg.setPixelType(RGB565_LITTLE_ENDIAN); ok = jpeg.decode(0, 0, 0); jpeg.close(); }
  if (!ok) Serial.printf("StoryPin: [jpegLoad] path=%s ok=no\n", path);
  return ok;
}

bool spvBegin() {
  fb = (uint16_t *)ps_malloc(FB_W * FB_H * 2);
  jbuf = (uint8_t *)ps_malloc(JBUF);
  Serial.printf("StoryPin: [spvBegin] psram=%u fb=%s\n", (unsigned)ESP.getPsramSize(), fb && jbuf ? "ok" : "failed");
  return fb && jbuf;
}

// JPEGDEC hands over MCU blocks; iWidthUsed clips the right edge (466 is not a multiple of 16).
static int onBlock(JPEGDRAW *p) {
  int w = min(p->iWidthUsed > 0 ? p->iWidthUsed : p->iWidth, FB_W - p->x);
  int h = min(p->iHeight, FB_H - p->y);
  for (int r = 0; r < h; r++) memcpy(fb + (p->y + r) * FB_W + p->x, p->pPixels + r * p->iWidth, w * 2);
  return 1;
}

bool spvOpen(Spv &s, const char *path) {
  bool wasFull = full;                           // §2h: a band clip after a full one is a handover
  spvClose(s);
  uint8_t hd[16];
  if (!s.src.open(path) || s.src.read(hd, 16) != 16 || (memcmp(hd, "SPV1", 4) != 0 && memcmp(hd, "SPV2", 4) != 0)) {
    Serial.printf("StoryPin: [spvOpen] path=%s ok=no\n", path);
    spvClose(s);
    return false;
  }
  s.stillReady = false;
  s.keyed = hd[3] == '2'; s.keyReady = false;
  s.w = hd[4] | hd[5] << 8; s.h = hd[6] | hd[7] << 8; s.fps = max(1, hd[8] | hd[9] << 8);
  s.pong = hd[10] & 1;
  s.n = hd[12] | hd[13] << 8 | hd[14] << 16 | (uint32_t)hd[15] << 24;
  if (s.w != FB_W || s.h > FB_H || s.n == 0 || s.n > 2000) { spvClose(s); return false; }
  full = s.h > 284;                              // WHY: keyed on the clip's height, never its path
  handover = wasFull && !full;
  s.off = (uint32_t *)malloc(4 * (s.n + 1));
  if (!s.off || s.src.read((uint8_t *)s.off, 4 * (s.n + 1)) != 4 * (int)(s.n + 1)) { spvClose(s); return false; }
  return true;
}

// One line per clip when it closes: what decoding and drawing a frame cost (ms), for the frame-rate headroom.
static void spvStats(Spv &s) {
  if (!s.dec.n) return;
  Serial.printf("StoryPin: [spv] frames=%u fps=%u decode ms min=%.1f avg=%.1f max=%.1f draw ms min=%.1f avg=%.1f max=%.1f mem=%d\n",
                (unsigned)s.dec.n, s.fps, s.dec.lo / 1000.0f, s.dec.sum / 1000.0f / s.dec.n, s.dec.hi / 1000.0f,
                s.draw.lo / 1000.0f, s.draw.sum / 1000.0f / s.draw.n, s.draw.hi / 1000.0f, s.src.mem != nullptr);
  if (s.gap.n) Serial.printf("StoryPin: [spv] shown fps=%.1f gap ms avg=%.1f max=%.1f\n", s.gap.n * 1e6f / (s.lastEnd - s.firstAt),
                             s.gap.sum / 1000.0f / s.gap.n, s.gap.hi / 1000.0f);
  s.dec = s.draw = s.gap = Spv::Stat();
  s.lastEnd = 0;
}

void spvClose(Spv &s) {
  if (s.n) full = false;
  spvStats(s);
  s.src.close();
  free(s.off);
  s.off = nullptr;
  s.n = 0;
}

// Push only what changed: each 16-row strip's changed span against what the screen holds (games.cpp push()).
// A full push after any pause (a panel, a game, the dark), on a new height, and every 40 frames to heal.
static uint16_t *held = nullptr, *strip = nullptr;   // the screen's band as last pushed; one strip for the bus
static int heldH = 0, sincePush = 0;
static uint32_t lastPush = 0, forget = 0;            // forget: strips (bit k = rows 16k..) drawn over by others
void spvForget(int y0, int y1) { for (int k = max(0, y0) / 16; k <= y1 / 16 && k < 32; k++) forget |= 1u << k; }
static void pushBand(int h) {
  if (!held) held = (uint16_t *)ps_malloc(FB_W * FB_H * 2);
  if (!strip) strip = (uint16_t *)malloc(FB_W * 16 * 2);
  bool whole = !held || !strip || h != heldH || millis() - lastPush > 250 || ++sincePush >= 40;
  lastPush = millis();
  if (whole) {
    gfx->draw16bitRGBBitmap(0, 0, fb, FB_W, h);
    if (held) memcpy(held, fb, FB_W * h * 2);
    heldH = held ? h : 0; sincePush = 0; forget = 0;
    return;
  }
  const int WW = FB_W / 2;                           // 32-bit words a row (466 is even)
  for (int y0 = 0, k = 0; y0 < h; y0 += 16, k++) {
    int rows = min(16, h - y0), lo = FB_W, hi = -1;
    if (forget >> k & 1) { lo = 0; hi = FB_W - 1; }
    else for (int r = 0; r < rows; r++) {
      const uint32_t *a = (const uint32_t *)(fb + (y0 + r) * FB_W), *b = (const uint32_t *)(held + (y0 + r) * FB_W);
      int l = 0; while (l < WW && a[l] == b[l]) l++;
      if (l == WW) continue;
      int e = WW - 1; while (a[e] == b[e]) e--;
      lo = min(lo, 2 * l); hi = max(hi, 2 * e + 1);
    }
    if (hi < lo) continue;
    int w = hi - lo + 1;                             // even x and width (GOT in games.cpp)
    for (int r = 0; r < rows; r++) { memcpy(strip + r * w, fb + (y0 + r) * FB_W + lo, w * 2); memcpy(held + (y0 + r) * FB_W + lo, strip + r * w, w * 2); }
    gfx->draw16bitRGBBitmap(lo, y0, strip, w, rows);
  }
  forget = 0;
}

// Frame i's bytes: from memory when the clip is unpacked, else read into jbuf. nullptr: missing or too big.
static const uint8_t *frameAt(Spv &s, uint32_t i, uint32_t &len) {
  len = s.off[i + 1] - s.off[i];
  const uint8_t *jp = s.src.at(s.off[i], len);     // packed clips: straight from memory, no copy
  if (!jp) { if (len == 0 || len > JBUF || !s.src.seek(s.off[i]) || s.src.read(jbuf, len) != (int)len) return nullptr; jp = jbuf; }
  return jp;
}
static bool jpegInto(const uint8_t *jp, uint32_t len, JPEG_DRAW_CALLBACK *cb) {
  if (!jpeg.openRAM((uint8_t *)jp, len, cb)) return false;
  jpeg.setPixelType(RGB565_LITTLE_ENDIAN);
  bool ok = jpeg.decode(0, 0, 0);
  jpeg.close();
  return ok;
}
static bool decodeWhole(Spv &s, uint32_t i) { uint32_t len; const uint8_t *jp = frameAt(s, i, len); return jp && jpegInto(jp, len, onBlock); }

// SPV2: the key once per clip, then each frame as the key with its own tiles laid over it.
static bool showKeyed(Spv &s, uint32_t i) {
  if (!keyb) keyb = (uint16_t *)ps_malloc(FB_W * FB_H * 2);
  if (!atl) atl = (uint16_t *)ps_malloc(ATL_W * ATL_H * 2);
  if (!keyb || !atl) { Serial.println("StoryPin: [spv] keyed clip, no PSRAM for its buffers"); return false; }
  if (!s.keyReady) {
    if (!decodeWhole(s, 0)) return false;
    memcpy(keyb, fb, FB_W * s.h * 2); s.keyReady = true;
    if (i == 0) return true;
  }
  uint32_t len; const uint8_t *p = frameAt(s, i, len);
  if (!p) return false;
  if (p[0] == 0xFF) return jpegInto(p, len, onBlock);   // a whole frame
  memcpy(fb, keyb, FB_W * s.h * 2);
  if (i == 0) return true;
  if (len < 4 || p[0] != 'T') return false;
  int cols = p[1], n = p[2] | p[3] << 8, tw = (FB_W + TL - 1) / TL;
  if (!n) return true;
  int rows = (n + cols - 1) / cols;
  if (cols == 0 || cols * TL > ATL_W || rows * TL > ATL_H || len < 4 + 2u * n) return false;
  imgOut = atl; imgW = cols * TL; imgH = rows * TL;
  if (!jpegInto(p + 4 + 2 * n, len - 4 - 2 * n, onImage)) return false;
  for (int k = 0; k < n; k++) {
    int t = p[4 + 2 * k] | p[5 + 2 * k] << 8, x = t % tw * TL, y = t / tw * TL;
    int w = min(TL, FB_W - x), h = min(TL, (int)s.h - y), ax = k % cols * TL, ay = k / cols * TL;
    for (int r = 0; r < h; r++) if (w > 0) memcpy(fb + (y + r) * FB_W + x, atl + (ay + r) * imgW + ax, w * 2);
  }
  return true;
}

bool spvShow(Spv &s, uint32_t i) {
  if (s.off && s.pong && i >= s.n && i < s.loop()) i = 2 * s.n - 2 - i;   // the way back
  if (!s.off || i >= s.n) return false;
  uint32_t t0 = micros();
  if (s.lastEnd) s.gap.add(t0 - s.lastEnd); else s.firstAt = t0;
  if (s.n == 1 && s.stillReady) {                 // a still: the clean picture again, only the overlays move
    if (!aliveApply(fb, still, FB_W, s.h)) memcpy(fb, still, FB_W * s.h * 2);   // §2t: a living photo, else the plain one
    uint32_t t1 = micros();
    petTint(fb, FB_W, s.h); zoomApply(fb, FB_W, s.h); findApply(fb, FB_W, s.h); dreamApply(fb, FB_W, s.h); if (!zoomActive()) aliveDraw(fb, FB_W, s.h); tapfxDraw(fb, FB_W, s.h); stepfxDraw(fb, FB_W, s.h); magicDraw(fb, FB_W, s.h); if (!zoomActive()) { choreDraw(fb, FB_W, s.h); petDraw(fb, FB_W, s.h); guideDraw(fb, FB_W, s.h); } pushBand(s.h);
    s.dec.add(t1 - t0); s.draw.add(micros() - t1); s.lastEnd = micros();
    return true;
  }
  bool ok = s.keyed ? showKeyed(s, i) : decodeWhole(s, i);
  if (ok && sign && sgy + sgh <= s.h && sgx + sgw <= FB_W)   // the day's sign, under the overlays
    for (int r = 0; r < sgh; r++) memcpy(fb + (sgy + r) * FB_W + sgx, sign + r * sgw, sgw * 2);
  if (ok && s.n == 1) {
    if (!still) still = (uint16_t *)ps_malloc(FB_W * FB_H * 2);
    if (still) { memcpy(still, fb, FB_W * s.h * 2); s.stillReady = true; }   // no buffer: decoded each time instead
  }
  uint32_t t1 = micros();
  if (ok) { petTint(fb, FB_W, s.h); zoomApply(fb, FB_W, s.h); findApply(fb, FB_W, s.h); dreamApply(fb, FB_W, s.h); if (!zoomActive()) aliveDraw(fb, FB_W, s.h); tapfxDraw(fb, FB_W, s.h); stepfxDraw(fb, FB_W, s.h); magicDraw(fb, FB_W, s.h); if (!zoomActive()) { choreDraw(fb, FB_W, s.h); petDraw(fb, FB_W, s.h); guideDraw(fb, FB_W, s.h); } pushBand(s.h); }
  uint32_t t2 = micros();
  if (ok) { s.dec.add(t1 - t0); s.draw.add(t2 - t1); }
  s.lastEnd = t2;
  return ok;
}

uint16_t *spvCanvas() { return fb; }

// Tests ("Kshot"): the picture band as it was last drawn, overlays and all, at half size: rows of hex RGB565.
void spvShot(int rows) {
  if (!fb) return;
  Serial.setTxTimeoutMs(100);                     // a 130 KB dump has to wait for the reader; nothing else does
  Serial.printf("SHOT %d %d\n", FB_W / 2, rows / 2);
  for (int y = 0; y < rows; y += 2) {
    for (int x = 0; x < FB_W; x += 2) Serial.printf("%04x", fb[y * FB_W + x]);
    Serial.println();
    delay(3);
  }
  Serial.println("SHOT END");
  Serial.flush();
  Serial.setTxTimeoutMs(0);
}
