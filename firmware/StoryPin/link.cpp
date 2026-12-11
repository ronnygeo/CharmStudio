#include "link.h"
#include <LittleFS.h>
#include "ble.h"
#include "board.h"
#include "clock.h"
#include "dayset.h"
#include "door.h"
#include "pin.h"
#include "face.h"
#include "net.h"
#include "panels.h"
#include "sound.h"
#include "stage.h"
#include "story.h"
#include <Preferences.h>

extern Preferences prefs;

static bool pairingShown = false;

// §3: the build as YYMMDDHHMM ("2611182318"), from __DATE__ ("Nov 18 2026") and __TIME__ ("23:18:57").
#if __has_include("stamp.h")
#include "stamp.h"                               // install.sh writes FW_STAMP on every build
#endif
static const char *fwCompact() {
#ifdef FW_STAMP
  return FW_STAMP;
#endif
  static char out[12];
  if (out[0]) return out;
  static const char *M = "JanFebMarAprMayJunJulAugSepOctNovDec";
  const char *d = __DATE__, *t = __TIME__;
  int mon = (int)(strstr(M, String(d).substring(0, 3).c_str()) - M) / 3 + 1;
  snprintf(out, sizeof out, "%c%c%02d%02d%c%c%c%c", d[9], d[10], mon, atoi(d + 4), t[0], t[1], t[3], t[4]);
  return out;
}

void wakeScreen(bool withBanner) {
  lastTouch = millis();
  if (!dark) return;
  dark = false;
  screenOn(true);
  if (settings || updating) return;
  if (withBanner && !preview) banner(); else stageRedraw();
}

void linkClock(time_t utc, long offset, bool test) {
  if (utc < 1767225600) { clockSet(utc, offset, test); return; }   // refused (logged there): the story stays put
  char was[12], d[12];
  storyDate(was, sizeof was);
  bool same = clockOk() && !preview;
  clockSet(utc, offset, test);
  preview = false;
  storyDate(d, sizeof d);
  Serial.printf("StoryPin: [linkClock] date=%s\n", d);
  if (same && !strcmp(was, d)) return;             // WHY: the app sends the time on every connect; the same day must not walk the child back home
  if (daySetting) daySetClose(false);              // a phone's time wins over a half-set day
  if (!settings && !updating && !pairingShown) openToday();   // never draw over a parent screen
}

static bool safePath(const char *p) { return p[0] == '/' && !strstr(p, "..") && strlen(p) < 40; }

static const char *barkPath() {
  static const char *CAND[] = {"/pl/friend.wav", "/fx/bark.wav"};
  for (const char *p : CAND) if (LittleFS.exists(p)) return p;
  return nullptr;
}

static char extra[120];                          // more for an "ok" reply (the direct link's details)

static const char *wifi(const char *arg) {
  if (!strcmp(arg, "forget")) { netHomeForget(); return nullptr; }
  if (strncmp(arg, "set ", 4)) return "want set|forget";
  char ssid[40], pass[72];
  const char *tab = strchr(arg + 4, '\t');
  if (!tab || tab - (arg + 4) < 1 || tab - (arg + 4) >= (int)sizeof ssid || strlen(tab + 1) >= sizeof pass) return "want <ssid><TAB><password>";
  strlcpy(ssid, arg + 4, tab - (arg + 4) + 1);
  strlcpy(pass, tab + 1, sizeof pass);
  if (updating) closeUpdate();
  return netHomeSet(ssid, pass) ? nullptr : "join";
}

// One command line: "<cmd> <arg>". Returns the reason for an error, or nullptr.
static const char *run(const char *cmd, const char *arg) {
  bool busy = settings || updating || daySetting;
  extra[0] = 0;
  if (!strcmp(cmd, "ping")) return nullptr;
  if (!strcmp(cmd, "wake")) { wakeScreen(true); return nullptr; }
  if (!strcmp(cmd, "volume")) { if (!isdigit((uint8_t)arg[0])) return "bad-number"; settingsVolume(atoi(arg)); return nullptr; }
  if (!strcmp(cmd, "time")) {
    const char *comma = strchr(arg, ',');
    if (!isdigit((uint8_t)arg[0]) || !comma) return "want <utc>,<offset>";
    linkClock((time_t)strtoll(arg, nullptr, 10), strtol(comma + 1, nullptr, 10));
    return nullptr;
  }
  if (!strcmp(cmd, "update")) {
    if (!strcmp(arg, "on")) {
      if (!netHomeSet()) return "no-wifi";
      wakeScreen(false);
      if (!updating || netState() == NET_LINK) openUpdate();
      return nullptr;
    }
    if (!strcmp(arg, "off")) { if (updating) closeUpdate(); return nullptr; }
    return "want on|off";
  }
  if (!strcmp(cmd, "link")) {
    if (!strcmp(arg, "off")) { if (updating) closeUpdate(); return nullptr; }
    if (strcmp(arg, "on")) return "want on|off";
    wakeScreen(false);
    openLink(false);
    if (netState() != NET_LINK) return "ap";
    snprintf(extra, sizeof extra, "{\"ssid\":\"%s\",\"pass\":\"%s\",\"ip\":\"192.168.4.1\",\"pin\":\"%s\"}", netSsid(), netPass(), netPin());
    return nullptr;
  }
  if (!strcmp(cmd, "wifi")) return wifi(arg);
  if (!strcmp(cmd, "unlock")) {
    if (!arg[0]) return "no-event";
    bool used = storyUnlock(arg);
    if (used && !busy && !preview && !dark && storyToday() != stageChapter()) openToday();   // dark: the next wake opens it
    return used ? nullptr : "unknown-event";
  }
  if (!strcmp(cmd, "aod")) {                       // §3b: the always-on face
    if (!strcmp(arg, "on") || !strcmp(arg, "off")) faceSet(!strcmp(arg, "on"));
    else if (strcmp(arg, "?")) return "bad-arg";
    strlcpy(extra, faceEnabled() ? "on" : "off", sizeof extra);
    return nullptr;
  }
  if (!strcmp(cmd, "pin")) {                       // §3: the app's chosen day instead of the calendar
    if (!strcmp(arg, "?")) { strlcpy(extra, pinId()[0] ? pinId() : "off", sizeof extra); return nullptr; }
    if (!strcmp(arg, "off")) pinClear();
    else if (!storyOk() || !pinSet(arg)) return "unknown";
    strlcpy(extra, pinId()[0] ? pinId() : "off", sizeof extra);
    if (!settings && !updating && !daySetting) { preview = false; openToday(); }
    return nullptr;
  }
  if (!strcmp(cmd, "door")) {                      // §2j: the grown-up's "Open it" button
    if (strcmp(arg, "open")) return "bad-arg";
    strlcpy(extra, doorBle(), sizeof extra);
    return nullptr;
  }
  if (!strcmp(cmd, "music")) {
    if (strcmp(arg, "on") && strcmp(arg, "off")) return "bad-arg";
    settingsMusic(!strcmp(arg, "on"));
    return nullptr;
  }
  if (!strcmp(cmd, "sound")) {
    const char *p = !strcmp(arg, "bark") ? barkPath() : (safePath(arg) && LittleFS.exists(arg) ? arg : nullptr);
    if (!p) return "no-such-sound";
    soundPlay(p);
    return nullptr;
  }
  if (!storyOk()) return "no-story";
  if (busy) return "busy";
  if (!strcmp(cmd, "fx")) {
    if (storyFx(arg).isNull()) return "unknown-fx";
    wakeScreen(false);
    bool over = mode == REACT ? reactResume : mode != WAIT;
    return startFx(arg, over) ? nullptr : "no-clip";
  }
  if (!strcmp(cmd, "place")) {
    int i = placeFind(arg);
    if (i < 0) return "unknown-place";
    wakeScreen(false);
    reactResume = false;
    storyReady = true;
    enterPlace(i);
    return nullptr;
  }
  if (!strcmp(cmd, "chapter")) {
    int i = storyFindChapter(arg);
    if (i < 0) return "unknown-chapter";
    wakeScreen(false);
    preview = true;
    openChapter(i);
    return nullptr;
  }
  return "unknown-command";
}

static void escape(char *out, size_t n, const char *s) {
  size_t o = 0;
  for (; *s && o + 3 < n; s++) {
    if (*s == '"' || *s == '\\') out[o++] = '\\';
    out[o++] = (*s >= 32 && *s < 127) ? *s : '?';
  }
  out[o] = 0;
}

static void status() {
  static uint32_t at = 0, fsAt = 0, batAt = 0;
  static unsigned used = 0, total = 0;
  static int bat = -1, found = 0, mv = 0, tc = 0, chg = 0;
  static uint32_t slowAt = 0;
  static bool usb = true;
  if (millis() - at < 1000) return;
  at = millis();
  // GOT: usedBytes walks the whole file system with its lock held (1-3.4 s): at start-up it held back the banner's
  // first frame and voice. The last count is kept in NVS; a fresh one is taken only while the screen is dark.
  if (!used) { used = prefs.getUInt("fsUsed", 0); total = prefs.getUInt("fsTotal", 0); }
  if (dark && !soundBusy() && (!fsAt || millis() - fsAt > 600000)) {
    fsAt = millis(); used = LittleFS.usedBytes(); total = LittleFS.totalBytes();
    if (used != prefs.getUInt("fsUsed", 0)) { prefs.putUInt("fsUsed", used); prefs.putUInt("fsTotal", total); }
  }
  if (!batAt || millis() - batAt > 10000) {
    batAt = millis(); halBattery(bat, usb);
    found = 0;
    for (int i = 0; i < storyChapters(); i++) found += storyFound(i);
  }
  // GOT: reading the power chip every second cost the frame loop ~12% (and a 1 s I2C stall now and then):
  // the charge state is read every 5 s, mV and °C every 30 s.
  static uint32_t chgAt = 0;
  if (!chgAt || millis() - chgAt > 5000) {
    chgAt = millis();
    int chgNow, mvNow, tcNow;
    halPowerStats(mvNow, chgNow, tcNow);
    chg = chgNow;
    if (!slowAt || millis() - slowAt > 30000) { slowAt = millis(); mv = mvNow; tc = tcNow; }
  }
  char title[44], j[240];
  escape(title, sizeof title, storyTitle());
  int c = stageChapter();
  char ext[80], tail[40], stor[32];               // §3: the stats card. Over 180 B: "up" goes first, then "tc",
  int low = !usb && bat >= 0 && bat < 20;          // then (update mode) "uk"/"tk", then the title is cut
  snprintf(ext, sizeof ext, ",\"mv\":%d,\"chg\":%d,\"found\":%d,\"aod\":%d,\"low\":%d", mv, chg, found, faceEnabled(), low);
  if (updating && netState() == NET_READY) snprintf(tail, sizeof tail, ",\"ip\":\"%s\",\"pin\":\"%s\"", netAddress().c_str(), netPin());
  else tail[0] = 0;
  snprintf(stor, sizeof stor, ",\"uk\":%u,\"tk\":%u", used / 1024, total / 1024);
  char tcs[12], ups[14];
  snprintf(tcs, sizeof tcs, ",\"tc\":%d", tc);
  snprintf(ups, sizeof ups, ",\"up\":%lu", (unsigned long)(millis() / 60000));
  int n = snprintf(j, sizeof j, "{\"fw\":\"%s\",\"story\":\"%s\",\"ch\":\"%s\",\"mode\":\"%s\",\"bat\":%d,\"usb\":%d",
                   fwCompact(), title, c >= 0 ? storyStr(storyChapter(c)["id"]) : "", pairingShown ? "settings" : stageModeName(), bat, usb);
  int rest = snprintf(nullptr, 0, ",\"wifi\":\"%s\",\"music\":%d", netHomeSet() ? "set" : "none", soundMusicIsOn());
  int must = tail[0] ? 0 : (int)strlen(stor);       // outside update mode the storage always goes
  int base = n + rest + (int)strlen(ext) + (int)strlen(tail) + must + 1;
  if (base > 180) {                                // still too long (update mode, a long title): the title gives way last
    int cut = max(0, (int)strlen(title) - (base - 180));
    title[cut] = 0;
    n = snprintf(j, sizeof j, "{\"fw\":\"%s\",\"story\":\"%s\",\"ch\":\"%s\",\"mode\":\"%s\",\"bat\":%d,\"usb\":%d",
                 fwCompact(), title, c >= 0 ? storyStr(storyChapter(c)["id"]) : "", pairingShown ? "settings" : stageModeName(), bat, usb);
    base = n + rest + (int)strlen(ext) + (int)strlen(tail) + must + 1;
  }
  bool withStor = !tail[0] || base + (int)strlen(stor) <= 180;
  if (withStor && tail[0]) base += strlen(stor);
  bool withTc = base + (int)strlen(tcs) <= 180, withUp = withTc && base + (int)strlen(tcs) + (int)strlen(ups) <= 180;
  n += snprintf(j + n, sizeof j - n, "%s,\"wifi\":\"%s\",\"music\":%d%s%s%s%s}", withStor ? stor : "", netHomeSet() ? "set" : "none",
                soundMusicIsOn(), ext, withTc ? tcs : "", withUp ? ups : "", tail);
  bleStatus(j);
}

static void pairing() {
  if (!blePairingChanged()) { if (pairingShown) lastTouch = millis(); return; }
  uint32_t k = blePasskey();
  if (k) {
    wakeScreen(false);
    pairingShown = true;
    drawPairing(k);
    return;
  }
  if (!pairingShown) return;
  pairingShown = false;
  gfx->fillScreen(RGB565_BLACK);
  if (updating) drawUpdate();
  else if (settings) openSettings();
  else stageRedraw();
}

void linkRun(const char *text) {
  char line[160];
  strlcpy(line, text, sizeof line);
  char *arg = strchr(line, ' ');
  if (arg) { *arg++ = 0; while (*arg == ' ') arg++; } else arg = line + strlen(line);
  bool secret = !strcmp(line, "wifi") || !strcmp(line, "link");   // WHY: no password or PIN in the USB log
  Serial.printf("StoryPin: [command] cmd=%s arg=%s\n", line, secret && strchr(arg, '\t') ? "set <hidden>" : arg);
  const char *err = pairingShown ? "pairing" : run(line, arg);
  char reply[200];
  if (err) snprintf(reply, sizeof reply, "err %s %s", line, err);
  else snprintf(reply, sizeof reply, "ok %s%s%s", line, extra[0] ? " " : "", extra);
  bleReply(reply, secret && !err && extra[0]);
}

void linkLoop() {
  bleLoop(!dark);
  if (bleWakeRequested()) { Serial.println("StoryPin: [link] bonded phone=wake"); wakeScreen(true); }
  pairing();
  char line[160];
  while (bleNextCommand(line, sizeof line)) linkRun(line);
  status();
}

bool linkPairing() { return pairingShown; }
