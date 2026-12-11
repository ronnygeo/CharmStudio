// The USB test and set-up commands (install.sh's clock, the tests' G/Q/C/K/B/Z lines). Moved out of
// StoryPin.ino (2026-12-01, the 300-line cap); the .ino keeps setup, the loop and the input polling.
#include <LittleFS.h>
#include <Preferences.h>
#include <esp_ota_ops.h>
#include "ble.h"
#include "board.h"
#include "caption.h"
#include "charge.h"
#include "clock.h"
#include "dayset.h"
#include "link.h"
#include "chores.h"
#include "pets.h"
#include "magic.h"
#include "zoom.h"
#include "cues.h"
#include "now.h"
#include "face.h"
#include "door.h"
#include "games.h"
#include "cook.h"
#include "acts.h"
#include "findfx.h"
#include "unpack.h"
#include "boottrace.h"
#include "net.h"
#include "panels.h"
#include "sound.h"
#include "spv.h"
#include "stage.h"
#include "story.h"
#include "serialcmd.h"
#include "blackbox.h"

extern Preferences prefs;
extern uint32_t napMs, napWakeS;
void loopLog();
// install.sh sends "T<utc seconds>,<offset>": the time and the Mac's offset from UTC (clock.h). Tests add ",test".
void serialClock() {
  if (!Serial.available()) return;
  String s = Serial.readStringUntil('\n');
  if (s.length() > 1 && s[0] == 'T' && isdigit((uint8_t)s[1])) {   // GOT: "Tlog 1" once set the clock to 1970
    int comma = s.indexOf(',');
    s.trim();                                     // "T<utc>,<offset>,test": a test date, never saved
    linkClock((time_t)strtoll(s.substring(1).c_str(), nullptr, 10), comma > 0 ? s.substring(comma + 1).toInt() : 0, s.endsWith(",test"));
  } else if (s.startsWith("C ")) {                // a phone command over USB, for tests (link.h)
    s.trim();
    linkRun(s.c_str() + 2);
  } else if (s.startsWith("Bkey ")) {              // tests: a side button's press, "Bkey big" (magic) or "Bkey small" (back)
    s.trim(); if (s.endsWith("big")) stageAction(); else stageBack();
  } else if (s.startsWith("Bpct ")) {              // tests: pretend the gauge reads N% on battery (-1: the real one)
    halPowerFake(s.substring(5).toInt());
  } else if (s.startsWith("Gchore")) {            // tests: every farm job ready again
    choreReset();
  } else if (s.startsWith("Kshot")) {            // tests: what the picture band shows, as hex over USB (spv.h)
    spvShot(gameOn() ? 466 : 284);
  } else if (s.startsWith("Gpet ")) {             // tests: "Gpet sad|grow|new" (pets.h)
    s.trim(); petTest(s.c_str() + 5);
  } else if (s.startsWith("Gfound")) {            // tests: today's chapter done, all its acts (the star then starts it again)
    actTestDone();
  } else if (s.startsWith("Gstart")) {            // the story from the top: progress, act, pin and door day go; settings stay
    storyFromTheTop();
  } else if (s.startsWith("Gfresh")) {            // tests: today's chapter is new again (a test that found it puts it back)
    if (storyToday() >= 0) { storyUnfind(storyToday()); prefs.remove("act"); }
  } else if (s.startsWith("Gsettings")) {         // tests: the settings screen, as a held side button opens it
    openSettings();
  } else if (s.startsWith("Gdark")) {             // tests: the idle screen-off, now, as after 30 s untouched
    clockSave(); dark = true; Serial.println("StoryPin: [loop] idle=dark (test)"); faceDark();
  } else if (s.startsWith("Gnap ")) {              // tests: "Gnap <idle s>,<wake s>": a short nap time, and a timed wake
    napMs = max(5L, s.substring(5).toInt()) * 1000UL; napWakeS = max(0L, s.substring(s.indexOf(',') + 1).toInt());
    Serial.printf("StoryPin: [nap] test idle=%lus wake=%lus\n", (unsigned long)(napMs / 1000), (unsigned long)napWakeS);
  } else if (s.startsWith("Nnow")) {               // tests: log each now-playing line
    nowTest(true);
  } else if (s.startsWith("Xprefetch ")) {         // tests: compare the seams with and without prefetch
    prefetchOn = s.substring(10).toInt() != 0;
    Serial.printf("StoryPin: [seam] prefetch=%d\n", prefetchOn);
  } else if (s.startsWith("Dtries ")) {            // tests: a supervised whisper check
    doorTestTries(s.substring(7).toInt());
  } else if (s.startsWith("Dforget")) {           // tests: today's door shows again
    prefs.remove("doorDate");
    Serial.println("StoryPin: [door] forgot today's door");
  } else if (s.startsWith("Mrub") || s.startsWith("Mshake")) {   // tests: a rub or a shake, as the touch and the sensor report one
    const char *how = s.startsWith("Mrub") ? "rub" : "shake";
    if (dark) wakeScreen(true);
    lastTouch = millis(); choreMove(how); stageMove(how);
    if (!strcmp(how, "shake")) magicTestShake();
    Serial.printf("StoryPin: [test] move=%s\n", how);
  } else if (s.startsWith("P")) {                 // a tap at x,y, for tests ("P233,140")
    int x = s.substring(1).toInt(), y = s.substring(s.indexOf(',') + 1).toInt();
    if (dark) wakeScreen(true);                   // GOT: a test tap on a dark screen was counted but never drawn
    lastTouch = millis();
    if (daySetting) daySetTap(x, y); else if (settings) settingsTap(x, y); else if (!updating) stageTap(x, y);
  } else if (s.startsWith("Xpower")) {            // tests: start the power chip again now
    i2cHold = true; delay(30);
    bool ok = halPowerBegin();
    i2cHold = false;
    Serial.printf("StoryPin: [power] again ok=%d ready=%d\n", (int)ok, (int)halPowerReady());
  } else if (halCommand(s)) {                    // board-only tests (src/boards)
  } else if (s.startsWith("Qgame ")) {            // tests: "Qgame rally" starts that game where the charm is now
    s.trim();
    if (dark) wakeScreen(true);
    Serial.printf("StoryPin: [test] game=%s ok=%d\n", s.c_str() + 6, (int)(mode == WAIT && gameStart(place, s.c_str() + 6)));
  } else if (s.startsWith("Qcook ")) {            // tests: "Qcook 3" the cooking class cooks recipe 3; "Qcook -1" the day's own
    cookPick(s.substring(6).toInt());
  } else if (s.startsWith("Qlook ")) {            // tests: "Qlook 2" every game shows look 2; "Qlook -1" the day's own
    gLookSet(s.substring(6).toInt());
  } else if (s.startsWith("Qfinger")) {           // tests: "Qfinger 300,200" a finger held there in a game; "Qfinger off"
    int c = s.indexOf(',');
    if (c < 0) gameFake(-1, -1); else gameFake(s.substring(8).toInt(), s.substring(c + 1).toInt());
  } else if (s.startsWith("Qtap")) {              // tests: "Qtap233,140,5,120" five taps 120 ms apart through the real queue,
    int c1 = s.indexOf(','), c2 = s.indexOf(',', c1 + 1), c3 = c2 > 0 ? s.indexOf(',', c2 + 1) : -1;   // made while the loop is held, as a busy charm would
    int x = s.substring(4).toInt(), y = s.substring(c1 + 1).toInt(), n = c2 > 0 ? s.substring(c2 + 1).toInt() : 1, gap = c3 > 0 ? s.substring(c3 + 1).toInt() : 0;
    if (dark) wakeScreen(true);
    lastTouch = millis();
    for (int k = 0; k < constrain(n, 1, 8); k++) { touchInject(x, y); if (gap) delay(constrain(gap, 0, 2000)); }
  } else if (s.startsWith("Z")) {                 // test the sleep path: wakes itself after Z<seconds>
    goodNight(max(5L, s.substring(1).toInt()), false);
  } else if (s.startsWith("S")) {                 // a diagnostic line set (the boot log is gone before USB opens)
    Serial.printf("StoryPin: [diag] story=%d title=\"%s\" chapters=%d places=%d mode=%s ch=%d psram=%u\n", storyOk(), storyTitle(),
                  storyChapters(), placeCount(), stageModeName(), stageChapter(), (unsigned)ESP.getFreePsram());
    bleLog();
    halPowerLog();
    magicLog();
    loopLog();
    bootLog();
    halDiag(Serial);
    Serial.printf("StoryPin: [diag] wake=%lu wakes=%lu\n", (unsigned long)wakeWhy, (unsigned long)boardWakes());
    bbPrint();
  }
}
