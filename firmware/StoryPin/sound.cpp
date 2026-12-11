// Two channels mixed on one task (CONTRACTS §2b): the sound (voice, effect, music box) and the scene's music
// loop under it, ducked ~12 dB while the sound plays, crossfaded ~0.5 s when the track changes.
#include "sound.h"
#include <Arduino.h>
#include <LittleFS.h>
#include "src/hal/charm_hal.h"
#include "unpack.h"
#include "loader.h"
#include "boottrace.h"

static const int RATE = 16000, CHUNK = 256;
static const int32_t UNIT = 32768, DUCKED = 8231;                 // -12 dB of 1.0 in Q15
static const int32_t XFADE = UNIT / (RATE / 2), DUCKSTEP = (UNIT - DUCKED) / (RATE * 150 / 1000), FAST = UNIT / (RATE / 25);
static bool ready = false;
static TaskHandle_t task = nullptr;
static char pending[48], queued[48], musWant[48];
static volatile bool restart = false, stopAll = false, musHold = false, musOn = true;
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;

static const int16_t STEP[89] = {7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767};
static const int8_t IDX[8] = {-1, -1, -1, -1, 2, 4, 6, 8};

// One file being decoded: WAV (16 kHz mono s16 after 44 bytes) or SPA ("SPA1" u32 samples, IMA ADPCM, low nibble first).
struct Dec {
  Src f;                                        // plain or packed (unpack.h)
  bool on = false, spa = false, loop = false;
  uint32_t total = 0, left = 0;
  int pred = 0, idx = 0, inN = 0, inPos = 0;     // inN/inPos: nibbles (SPA) or bytes (WAV)
  int32_t gain = 0, to = 0, step = 0;           // music only: the fade
  uint8_t in[512];
};
static Dec fx, cur, old;
static char fxPath[48];                           // what the sound channel is playing, for caption cues
static volatile uint32_t fxAt = 0;                          // old: the track fading out under the new one

static void decRewind(Dec &d) { d.f.seek(d.spa ? 8 : 44); d.left = d.total; d.pred = d.idx = d.inN = d.inPos = 0; }
static void decClose(Dec &d) { d.f.close(); d.on = false; }

// From a Src already opened (by the loader, or just now): the header, then ready to decode.
static bool decStart(Dec &d, Src &s, const char *path, bool loop) {
  decClose(d);
  d.f = s; s.release();
  d.spa = strstr(path, ".spa") != nullptr;
  d.loop = loop;
  uint8_t hd[8];
  if (d.spa && (d.f.read(hd, 8) != 8 || memcmp(hd, "SPA1", 4))) { d.f.close(); return false; }
  d.total = d.spa ? (hd[4] | hd[5] << 8 | hd[6] << 16 | (uint32_t)hd[7] << 24) : (d.f.len > 44 ? (d.f.len - 44) / 2 : 0);
  decRewind(d);
  d.on = d.total > 0;
  if (!d.on) d.f.close();
  return d.on;
}

static bool decOpen(Dec &d, const char *path, bool loop) {
  uint32_t t0 = millis();
  Src s;
  bool ok = s.open(path) && decStart(d, s, path, loop);
  uint32_t ms = millis() - t0;
  if (ms > 15) Serial.printf("StoryPin: [sound] open path=%s ms=%u (the speaker waited)\n", path, (unsigned)ms);
  return ok;
}

static char musWait[48];                          // the next track, asked of the loader, still unpacking
// GOT: between taking a queued line and opening it, nothing looked busy, so a tap at the end of the shing skipped
// the act's reveal voice: the hand-over counts as busy.
static volatile bool opening = false;

// n samples into o; fewer only at the end of a file that does not loop (then it is closed).
static int decode(Dec &d, int16_t *o, int n) {
  int k = 0, empty = 0;
  while (k < n && d.on) {
    if (!d.left) { if (!d.loop) break; decRewind(d); }  // WHY: encoder starts at pred 0, idx 0: a seamless loop
    if (d.inPos >= d.inN) {
      int got = d.f.read(d.in, sizeof d.in);
      d.inPos = 0; d.inN = got > 0 ? (d.spa ? got * 2 : got & ~1) : 0;
      if (!d.inN) { if (!d.loop || ++empty > 1) break; decRewind(d); continue; }
    }
    if (d.spa) {
      int nib = (d.in[d.inPos >> 1] >> (d.inPos & 1 ? 4 : 0)) & 15, step = STEP[d.idx], q = step >> 3;
      if (nib & 4) q += step;
      if (nib & 2) q += step >> 1;
      if (nib & 1) q += step >> 2;
      d.pred = constrain(d.pred + (nib & 8 ? -q : q), -32768, 32767);
      d.idx = constrain(d.idx + IDX[nib & 7], 0, 88);
      o[k++] = d.pred; d.inPos++;
    } else { o[k++] = (int16_t)(d.in[d.inPos] | d.in[d.inPos + 1] << 8); d.inPos += 2; }
    d.left--;
  }
  if (k < n) decClose(d);
  return k;
}

static void fade(Dec &d, int32_t to, int32_t step) { d.to = to; d.step = step; }
static void retire(int32_t step) {               // the current track becomes the one fading out
  decClose(old);
  if (!cur.on) return;
  old = cur; cur.on = false; cur.f.release();   // old owns the unpacked copy now
  fade(old, 0, step);
}

// The music wanted now: the scene's track while music is on and nothing holds it (dark, settings, update).
static void musicTick(char *playing, size_t n) {
  char want[48];
  portENTER_CRITICAL(&mux);
  strlcpy(want, musOn && !musHold ? musWant : "", sizeof want);
  portEXIT_CRITICAL(&mux);
  if (strcmp(want, playing)) {                     // a new track: unpacked aside while this one plays on
    strlcpy(playing, want, n);
    strlcpy(musWait, want, sizeof musWait);
    if (want[0]) loaderAsk(0, want);
    else { retire(XFADE); Serial.println("StoryPin: [music] track=none"); }
  }
  if (!musWait[0]) return;
  Src s;
  int r = loaderTake(0, musWait, s);
  if (r == 0) return;
  retire(XFADE);
  bool ok = r > 0 ? decStart(cur, s, musWait, true) : decOpen(cur, musWait, true);   // failed aside: the old way
  if (ok) { cur.gain = 0; fade(cur, UNIT, XFADE); }
  Serial.printf("StoryPin: [music] track=%s ok=%d via=%s heap=%u\n", musWait, ok, r > 0 ? "loader" : "direct",
                (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  musWait[0] = 0;
}

static int32_t ramp(Dec &d) {
  if (d.gain < d.to) d.gain = min(d.gain + d.step, d.to); else if (d.gain > d.to) d.gain = max(d.gain - d.step, d.to);
  return d.gain;
}

// REF: CONTRACTS §2aa — a game's blip: a decaying sine mixed over everything, so it never waits for a file.
static volatile uint32_t blipInc = 0, blipLeft = 0, blipLen = 1;
void soundBlip(int hz, int ms) {
  if (!ready || !task) return;
  blipLen = max(1, RATE * ms / 1000); blipInc = (uint32_t)((uint64_t)hz * 4294967296ull / RATE); blipLeft = blipLen;
  xTaskNotifyGive(task);
}
bool soundBlipping() { return blipLeft > 0; }
static int32_t blipNext() {                       // WHY a triangle: no table, no float in the mixer; softened by the decay
  static uint32_t ph = 0;
  if (!blipLeft) { ph = 0; return 0; }
  ph += blipInc;
  int32_t tri = (int32_t)(ph >> 16) - 32768; tri = (tri < 0 ? -tri : tri) - 16384;   // -16384..16384
  int32_t env = (int32_t)((uint64_t)blipLeft * 32768 / blipLen);
  blipLeft--;
  return (tri * (env >> 2)) >> 15;               // a quarter of full scale at its loudest
}

static void playTask(void *) {
  bootMark("sound-task");
  static int16_t a[CHUNK], m[CHUNK], o[CHUNK], stereo[CHUNK * 2];
  static char playing[48] = "";
  int32_t duck = UNIT, ahead = 0;
  uint32_t last = 0, under = 0, loggedAt = 0;
  for (;;) {
    if (stopAll) { stopAll = false; decClose(fx); retire(FAST); old.step = FAST; playing[0] = musWait[0] = 0; }   // before sleep
    if (restart || !fx.on) {                        // the asked-for sound, then whatever was queued behind it
      char path[48];
      portENTER_CRITICAL(&mux);
      if (pending[0]) { strlcpy(path, pending, sizeof path); pending[0] = 0; opening = true; }
      else if (!fx.on) { strlcpy(path, queued, sizeof path); opening = queued[0] != 0; queued[0] = 0; }
      else path[0] = 0;
      restart = false;
      portEXIT_CRITICAL(&mux);
      // WHY: a voice line inflates in 8-36 ms, inside the 90 ms DMA buffer; through the loader it waited
      // behind Bluetooth start-up for 1-2.5 s. Only the music (85-117 ms) goes aside.
      if (path[0] && !decOpen(fx, path, false)) Serial.printf("StoryPin: [playTask] path=%s ok=no\n", path);
      else if (path[0]) { bootMark("voice-open"); portENTER_CRITICAL(&mux); strlcpy(fxPath, path, sizeof fxPath); fxAt = millis(); portEXIT_CRITICAL(&mux); }
      opening = false;                              // open now (fx.on) or failed: either way the hand-over is over
    }
    musicTick(playing, sizeof playing);
    if (old.on && !old.gain) decClose(old);
    if (!fx.on && !cur.on && !old.on && musWait[0] && !blipLeft) { vTaskDelay(pdMS_TO_TICKS(4)); continue; }   // only waiting
    if (!fx.on && !cur.on && !old.on && !queued[0] && !pending[0] && !blipLeft) {   // all quiet: tail out, amp off, wait
      if (halAudioAmpOn()) { vTaskDelay(pdMS_TO_TICKS(120)); if (!fx.on && !pending[0] && !queued[0] && !cur.on) halAudioAmp(false); }
      duck = UNIT; ahead = 0; last = 0;
      ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(500));
      continue;
    }
    halAudioAmp(true);                         // the speaker amplifier, on only while something plays
    int na = fx.on ? decode(fx, a, CHUNK) : 0;
    int nc = cur.on ? decode(cur, o, CHUNK) : 0;
    for (int i = 0; i < CHUNK; i++) m[i] = i < nc ? (int16_t)((int32_t)o[i] * ramp(cur) >> 15) : 0;
    int no = old.on ? decode(old, o, CHUNK) : 0;
    static uint32_t spokeAt = 0;                   // WHY: a bark then a voice 0.5 s later made the music swell between them
    if (na > 0 || pending[0] || queued[0]) spokeAt = millis();
    bool speaking = millis() - spokeAt < 800;
    static bool ducked = false;
    if (speaking != ducked && (cur.on || old.on)) { ducked = speaking; Serial.printf("StoryPin: [music] duck=%s\n", speaking ? "on" : "off"); }
    for (int i = 0; i < CHUNK; i++) {
      int32_t s = m[i];
      if (i < no) s += (int32_t)o[i] * ramp(old) >> 15;
      int32_t dto = speaking ? DUCKED : UNIT;
      duck = duck < dto ? min(duck + DUCKSTEP, dto) : max(duck - DUCKSTEP, dto);
      s = (s * duck >> 15) + (i < na ? a[i] : 0) + blipNext();   // int32 accumulate, then saturate
      stereo[2 * i] = stereo[2 * i + 1] = (int16_t)constrain(s, -32768, 32767);
    }
    uint32_t now = micros();                        // what the DMA still holds (90 ms); below 0 it ran dry
    if (last) {
      ahead -= (int32_t)(now - last);
      if (ahead < 0) { under++; Serial.printf("StoryPin: [sound] underrun t=%lu late=%dms fx=%s\n", (unsigned long)millis(), (int)(-ahead / 1000), fx.on ? fxPath : "-"); ahead = 0; }
    }
    if (na > 0) bootMark("voice-out");
    uint32_t w0 = millis();
    halAudioWrite(stereo, CHUNK * 4);
    bootSlow("i2s", millis() - w0);
    last = micros();
    ahead = min(ahead + CHUNK * 1000000 / RATE, (int32_t)90000);
    if (under && millis() - loggedAt >= 1000) {
      loggedAt = millis();
      Serial.printf("StoryPin: [sound] underruns=%u heap=%u\n", (unsigned)under, (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
      under = 0;
    }
  }
}

bool soundBegin() {
  if (!halAudioBegin(RATE)) return false;
  loaderBegin();
  xTaskCreatePinnedToCore(playTask, "sound", 6144, nullptr, 3, &task, 0);
  ready = true;
  Serial.printf("StoryPin: [soundBegin] ok mixer=2ch heap=%u\n", (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  return true;
}

void soundPlay(const char *path) {
  if (!ready) return;
  portENTER_CRITICAL(&mux);
  strlcpy(pending, path, sizeof(pending));
  queued[0] = 0;
  restart = true;
  portEXIT_CRITICAL(&mux);
  xTaskNotifyGive(task);
}

// Before sleep or off: the sound cut, the music faded in ~40 ms and held, the amp off.
void soundStop() {
  if (!ready) return;
  portENTER_CRITICAL(&mux);
  pending[0] = queued[0] = 0;
  restart = stopAll = musHold = true;
  portEXIT_CRITICAL(&mux);
  xTaskNotifyGive(task);
  delay(150);
  halAudioAmp(false);
}

void soundVolume(int percent) { if (ready) halAudioVolume(percent); }

void soundQueue(const char *path) {
  if (!ready) return;
  portENTER_CRITICAL(&mux);
  strlcpy(queued, path, sizeof(queued));
  portEXIT_CRITICAL(&mux);
  xTaskNotifyGive(task);
}

void soundMusic(const char *path) {
  if (!ready || !path) return;
  portENTER_CRITICAL(&mux);
  bool same = !strcmp(musWant, path);
  if (!same) strlcpy(musWant, path, sizeof musWant);
  portEXIT_CRITICAL(&mux);
  if (!same) xTaskNotifyGive(task);
}

void soundMusicHold(bool hold) {
  if (!ready || musHold == hold) return;
  musHold = hold;
  xTaskNotifyGive(task);
}

void soundMusicOn(bool on) {
  if (musOn == on) return;
  musOn = on;
  Serial.printf("StoryPin: [music] on=%d\n", on);
  if (ready) xTaskNotifyGive(task);
}

bool soundMusicIsOn() { return musOn; }

bool soundPlaying(const char *path, uint32_t &since) {
  portENTER_CRITICAL(&mux);
  bool on = fx.on && !strcmp(fxPath, path);
  since = fxAt;
  portEXIT_CRITICAL(&mux);
  return on;
}

size_t soundMicRead(int16_t *mono, size_t n) {
  static int16_t st[320 * 2];
  if (!ready) return 0;
  size_t done = 0;
  while (done < n) {
    size_t want = min((size_t)320, n - done), got = halAudioRead(st, want * 4) / 4;
    if (!got) break;
    for (size_t i = 0; i < got; i++) mono[done + i] = (int16_t)(((int32_t)st[2 * i] + st[2 * i + 1]) / 2);
    done += got;
  }
  return done;
}

bool soundBusy() { return fx.on || pending[0] || queued[0] || opening; }
