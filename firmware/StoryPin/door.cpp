#include "door.h"
#include <LittleFS.h>
#include <Preferences.h>
#include <algorithm>
#include "acts.h"
#include "pin.h"
#include "cues.h"
#include "src/hal/charm_hal.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include "tapfx.h"

extern Preferences prefs;
bool doorShowing = false;
static bool opening = false, micOk = false;
static int misses = 0, triesTest = 0;           // triesTest: USB "Dtries N" for a supervised whisper check
static uint32_t shownAt = 0;
static TaskHandle_t task = nullptr;
static volatile bool listening = false, paused = false;
static volatile int evt = 0, evtMs = 0;            // 1 hit, 2 miss (task → loop)
static volatile float evtDb = 0, level = 0, wFloor = 0, wPeak = -120;
static volatile int missWhy = 0;                   // 0 quiet window, 1 too short, 2 too long

static JsonObject door() { return storyDoor(); }
static void today(char *d, size_t n) { storyDate(d, n); }

bool doorWanted(int i) {
  JsonObject d = door();
  if (d.isNull() || preview || doorShowing || pinChapter() == i) return false;   // a pinned day has no door
  char t[12];
  today(t, sizeof t);
  const char *date = storyStr(storyChapter(i)["when"]["date"]);
  return t[0] && !strcmp(date, t) && prefs.getString("doorDate", "") != t;
}

// 20 ms frames: the room floor is the window's 10th-percentile level; a run over floor + db, with gaps under
// 200 ms bridged, is a hit when min_ms..max_ms long. A quiet ~6 s window, or a run of the wrong length, is a miss.
static void listenTask(void *) {
  static int16_t pcm[320];
  static float hist[300], tmp[300];
  for (;;) {
    if (!listening) { vTaskDelay(pdMS_TO_TICKS(50)); continue; }
    JsonObject l = door()["listen"];
    int minMs = l["min_ms"] | 300, maxMs = l["max_ms"] | 2000;
    float thr = l["db"] | 10;
    int n = 0, runS = -1, runE = -1, lastAct = -100;
    float floorDb = -60, peak = -120;
    uint32_t quietUntil = 0;
    while (listening) {
      if (soundMicRead(pcm, 320) != 320) {
        static uint32_t saidAt = 0;
        if (millis() - saidAt > 2000) { saidAt = millis(); Serial.println("StoryPin: [door] mic read short: no samples"); }
        vTaskDelay(pdMS_TO_TICKS(5)); continue;
      }
      if (paused || soundBusy()) { quietUntil = millis() + 400; level = 0; continue; }   // WHY: never hear our own voice
      if (millis() < quietUntil) continue;
      double s = 0;
      for (int i = 0; i < 320; i++) s += (double)pcm[i] * pcm[i];
      float db = 10 * log10f((float)(s / 320) / (32768.0f * 32768.0f) + 1e-12f);
      hist[n] = db;
      if (n % 10 == 9 || n == 24) { memcpy(tmp, hist, (n + 1) * sizeof(float)); std::sort(tmp, tmp + n + 1); floorDb = tmp[(n + 1) / 10]; }
      peak = max(peak, db);
      level = constrain((db - floorDb) / (2 * thr), 0.0f, 1.0f);
      bool active = n >= 25 && db >= floorDb + thr;
      if (active) { if (n - lastAct > 10) runS = n; runE = n; lastAct = n; }
      bool ended = runS >= 0 && n - lastAct > 10;
      n++;
      if (ended) {
        int ms = (runE - runS + 1) * 20;
        runS = -1;
        Serial.printf("StoryPin: [door] burst ms=%d floor=%.1f peak=%.1f over=%.1f verdict=%s\n", ms, floorDb, peak, peak - floorDb,
                      ms >= minMs && ms <= maxMs ? "hit" : ms < 60 ? "blip" : ms < minMs ? "too-short" : "too-long");
        if (ms >= minMs && ms <= maxMs) { evtMs = ms; evtDb = peak - floorDb; wFloor = floorDb; wPeak = peak; evt = 1; break; }
        if (ms >= 60) { evtMs = ms; missWhy = ms < minMs ? 1 : 2; wFloor = floorDb; wPeak = peak; evt = 2; break; }
      }
      if (n >= 300) { evtMs = 0; missWhy = 0; wFloor = floorDb; wPeak = peak; evt = 2; break; }
    }
    while (evt && listening) vTaskDelay(pdMS_TO_TICKS(10));   // the loop takes it, then a fresh window
  }
}

static void open(const char *via) {
  JsonObject d = door();
  listening = false;
  halMicOff();
  tapfxMeter(-1, -1, -1);
  char t[12];
  today(t, sizeof t);
  prefs.putString("doorDate", t);
  opening = true;
  Serial.printf("StoryPin: [door] open via=%s misses=%d after=%ums\n", via, misses, (unsigned)(millis() - shownAt));
  if (!playClip(storyStr(d["open"]))) { doorClipEnd(); return; }
  say(storyStr(d["yes_words"]));
  const char *y = storyStr(d["yes"]);
  if (y[0] && LittleFS.exists(y)) { soundPlay(y); cueVoice(y); }
  if (LittleFS.exists("/snd/shing.wav")) soundQueue("/snd/shing.wav");   // the chime
}

bool doorShow(int i) {
  JsonObject d = door();
  if (!playClip(storyStr(d["idle"]))) { Serial.println("StoryPin: [door] idle clip missing: no door"); return false; }
  char t[12];
  today(t, sizeof t);
  doorShowing = true; opening = false; misses = 0; evt = 0; shownAt = millis();
  say(storyStr(d["words"]));
  const char *v = storyStr(d["voice"]);
  if (v[0] && LittleFS.exists(v)) { soundPlay(v); cueVoice(v); }
  micOk = halMicOn();
  JsonArray k = d["keyhole"];
  tapfxMeter(k[0] | 233, k[1] | 186, micOk ? 0 : -1);
  if (micOk && !task) xTaskCreatePinnedToCore(listenTask, "door", 4096, nullptr, 1, &task, 0);
  listening = micOk;
  Serial.printf("StoryPin: [door] show date=%s ch=%s mic=%s\n", t, storyStr(storyChapter(i)["id"]), micOk ? "on" : "failed (a tap opens it)");
  return true;
}

void doorCancel() {
  if (!doorShowing) return;
  listening = false;
  halMicOff();
  tapfxMeter(-1, -1, -1);
  doorShowing = opening = false;
  Serial.println("StoryPin: [door] cancel");
}

void doorTap() { if (doorShowing && !opening && !micOk) open("nomic"); }

void doorLoop(bool dark) {
  if (!doorShowing || opening) return;
  paused = dark;
  JsonArray k = door()["keyhole"];
  if (micOk) tapfxMeter(k[0] | 233, k[1] | 186, level);
  int e = evt;
  if (!e) return;
  Serial.printf("StoryPin: [door] level floor=%.1f peak=%.1f\n", (float)wFloor, (float)wPeak);
  if (e == 1) { Serial.printf("StoryPin: [door] hit ms=%d db=%.1f\n", (int)evtMs, (float)evtDb); evt = 0; open("whisper"); return; }
  misses++;
  static const char *WHY[] = {"quiet", "too-short", "too-long"};
  Serial.printf("StoryPin: [door] miss n=%d why=%s ms=%d\n", misses, WHY[missWhy], (int)evtMs);
  evt = 0;
  if (misses >= (triesTest ? triesTest : door()["listen"]["tries"] | 2)) open("tries");
}

void doorClipEnd() {
  if (!opening) { frame = 0; return; }            // the sleeping door loops
  doorShowing = opening = false;
  Serial.println("StoryPin: [door] done: on to the chapter");
  openChapterAt(act);
}

void doorTestTries(int n) { triesTest = max(0, n); Serial.printf("StoryPin: [door] test tries=%d\n", triesTest); }

const char *doorBle() {
  if (door().isNull()) return "none";
  if (doorShowing) { if (opening) return "already"; open("ble"); return "opened"; }
  int i = storyToday();
  char t[12];
  today(t, sizeof t);
  if (i < 0 || strcmp(storyStr(storyChapter(i)["when"]["date"]), t)) return "none";   // no door today
  if (prefs.getString("doorDate", "") == t) return "already";
  prefs.putString("doorDate", t);
  Serial.printf("StoryPin: [door] open via=ble date=%s (ahead of time)\n", t);
  return "opened";
}
