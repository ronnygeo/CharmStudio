#include "net.h"
#include <ESPmDNS.h>
#include <esp_mac.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <Update.h>
#include <WebServer.h>
#include <WiFi.h>
#include "board.h"
#include "clock.h"

static WebServer server(80);
static Preferences np;
static NetState state = NET_OFF;
static bool changed = false, routes = false, upOk = false;
static char status[64] = "", pin[8] = "", ssid[20] = "", pass[20] = "";
static uint32_t joinAt = 0, lastReq = 0;
static File up;
static const uint32_t LINK_IDLE_MS = 120000, JOIN_MS = 20000, CHECK_MS = 15000;

static void note(const char *fmt, const char *arg = "") {
  snprintf(status, sizeof status, fmt, arg);
  changed = true;
  Serial.printf("StoryPin: [net] %s\n", status);
}
static void to(NetState s) { state = s; changed = true; Serial.printf("StoryPin: [net] state=%d\n", s); }

// WHY: the PIN is on the screen or sent over encrypted BLE, so only the holder or a bonded phone writes.
static bool allowed() {
  lastReq = millis();
  return (state == NET_READY || state == NET_LINK) && server.arg("pin") == pin;
}
static bool safePath(const String &p) { return p.startsWith("/") && p.indexOf("..") < 0 && p.length() < 40; }

static void prefsOpen() { static bool opened = false; if (!opened) opened = np.begin("net", false); }

static void join() {
  String s = np.getString("ssid", ""), p = np.getString("pass", "");
  WiFi.mode(WIFI_STA);
  WiFi.begin(s.c_str(), p.c_str());
  joinAt = millis();
  to(NET_JOINING);
}

static void newSecrets() {
  static const char A[] = "abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXY2346789";   // no look-alikes
  for (int i = 0; i < 16; i++) pass[i] = A[esp_random() % (sizeof A - 1)];
  pass[16] = 0;
  snprintf(pin, sizeof pin, "%06u", (unsigned)(esp_random() % 1000000));
  uint8_t mac[6];
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  snprintf(ssid, sizeof ssid, "StoryCharm-%02X%02X", mac[4], mac[5]);
}

static void onFile() {                    // multipart upload to ?path=/d01/scene.spv
  HTTPUpload &u = server.upload();
  if (u.status == UPLOAD_FILE_START) {
    String p = server.arg("path");
    upOk = allowed() && safePath(p);
    if (upOk) { up = LittleFS.open(p, "w", true); upOk = (bool)up; note("writing %s", p.c_str()); }
  } else if (u.status == UPLOAD_FILE_WRITE) {
    if (upOk && up.write(u.buf, u.currentSize) != u.currentSize) upOk = false;
  } else if (up) up.close();
}

// GOT: a whole-chip image (the release's charm-firmware.bin) starts with 0xE9 too. Only an app has this marker.
static bool isApp(const uint8_t *b, size_t n) {
  static const uint8_t MARK[4] = {0x32, 0x54, 0xCD, 0xAB};   // esp_app_desc_t magic, after the two headers
  return n >= 36 && b[0] == 0xE9 && !memcmp(b + 32, MARK, 4);
}

// The charm is on USB now, or comes back to it within a second and a half: one bad reading decides nothing.
static bool usbSteady() {
  for (uint32_t t = millis(); millis() - t < 1500; delay(50)) if (halPowerSafeForFirmware()) return true;
  return false;
}

static void onFirmware() {
  HTTPUpload &u = server.upload();
  static bool first = false;
  static uint32_t usbAt = 0;                      // when USB power was last seen
  if (u.status == UPLOAD_FILE_START) {
    bool power = usbSteady();
    usbAt = millis();
    first = true;
    upOk = allowed() && power && Update.begin(UPDATE_SIZE_UNKNOWN);
    note(upOk ? "receiving new firmware" : power ? "firmware refused" : "plug in USB to update firmware");
  } else if (u.status == UPLOAD_FILE_WRITE) {
    if (upOk && first && !isApp(u.buf, u.currentSize)) { upOk = false; Update.abort(); note("not a charm update, old firmware kept"); }
    first = false;
    static uint32_t checked = 0;
    if (upOk && millis() - checked > 250) {       // unplugged for 2 s mid-transfer: stop; the old firmware stays
      checked = millis();
      if (halPowerSafeForFirmware()) usbAt = millis();
      else if (millis() - usbAt > 2000) { upOk = false; Update.abort(); note("unplugged: update stopped, old firmware kept"); }
    }
    if (upOk && Update.write(u.buf, u.currentSize) != u.currentSize) upOk = false;
  } else if (u.status == UPLOAD_FILE_END) {
    if (upOk && !usbSteady()) { upOk = false; Update.abort(); note("unplugged: update stopped, old firmware kept"); }
    upOk = upOk && Update.end(true);     // verifies the image; the old firmware stays if this fails
  } else Update.abort();
}

static void addRoutes() {
  if (routes) return;
  routes = true;
  server.on("/info", HTTP_GET, [] {
    if (!allowed()) { server.send(403, "text/plain", "pin"); return; }
    char j[160];
    snprintf(j, sizeof j, "{\"built\":\"%s %s\",\"used\":%u,\"total\":%u}", __DATE__, __TIME__, (unsigned)LittleFS.usedBytes(), (unsigned)LittleFS.totalBytes());
    server.send(200, "application/json", j);
  });
  server.on("/manifest", HTTP_GET, [] {
    if (!allowed()) { server.send(403, "text/plain", "pin"); return; }
    File f = LittleFS.open("/manifest.txt", "r");
    if (!f) { server.send(200, "text/plain", ""); return; }
    server.streamFile(f, "text/plain"); f.close();
  });
  server.on("/file", HTTP_POST, [] { server.send(!allowed() ? 403 : upOk ? 200 : 500, "text/plain", upOk ? "ok" : "failed"); }, onFile);
  server.on("/delete", HTTP_POST, [] {
    String p = server.arg("path");
    if (!allowed() || !safePath(p)) { server.send(403, "text/plain", "no"); return; }
    LittleFS.remove(p); note("removed %s", p.c_str()); server.send(200, "text/plain", "ok");
  });
  server.on("/clock", HTTP_POST, [] {
    if (!allowed()) { server.send(403, "text/plain", "pin"); return; }
    clockSet((time_t)strtoll(server.arg("t").c_str(), nullptr, 10), server.arg("off").toInt()); note("clock set"); server.send(200, "text/plain", "ok");
  });
  server.on("/firmware", HTTP_POST, [] {
    server.send(!allowed() ? 403 : upOk ? 200 : 500, "text/plain", upOk ? "ok, restarting" : "failed");
    if (allowed() && upOk) { note("firmware ok, restarting"); delay(800); ESP.restart(); }
  }, onFirmware);
  server.onNotFound([] { server.send(404, "text/plain", "story charm"); });
}

void netBegin() {
  prefsOpen();
  if (!netHomeSet()) { netLink(); return; }
  netStop();
  addRoutes();
  snprintf(pin, sizeof pin, "%06u", (unsigned)(esp_random() % 1000000));
  status[0] = 0;
  join();
  server.begin();
}

void netLink() {
  netStop();
  addRoutes();
  newSecrets();
  status[0] = 0;
  WiFi.mode(WIFI_AP);
  bool ok = WiFi.softAP(ssid, pass);             // WPA2-PSK, 192.168.4.1
  lastReq = millis();
  server.begin();
  Serial.printf("StoryPin: [net] link=%s ssid=%s heap=%u\n", ok ? "on" : "failed", ssid, (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  to(ok ? NET_LINK : NET_FAILED);
}

void netStop() {
  if (state == NET_OFF) return;
  server.stop(); MDNS.end();
  WiFi.softAPdisconnect(true);
  WiFi.disconnect(true); WiFi.mode(WIFI_OFF);
  to(NET_OFF);
}

void netLoop() {
  if (state == NET_OFF) return;
  if (state == NET_JOINING) {
    if (WiFi.status() == WL_CONNECTED) { MDNS.begin("storypin"); MDNS.addService("http", "tcp", 80); clockNet(); to(NET_READY); }
    else if (millis() - joinAt > JOIN_MS) { WiFi.disconnect(true); to(NET_FAILED); }   // bounded: never spins forever
  }
  server.handleClient();
}

NetState netState() { return state; }
bool netChanged() { bool c = changed; changed = false; return c; }
const char *netStatus() { return status; }
String netAddress() { return state == NET_READY ? WiFi.localIP().toString() : String("192.168.4.1"); }
const char *netPin() { return pin; }
const char *netSsid() { return ssid; }
const char *netPass() { return pass; }
bool netIdle() { return state == NET_LINK && millis() - lastReq > LINK_IDLE_MS; }
uint32_t netLastRequest() { return lastReq; }
bool netHomeSet() { prefsOpen(); return np.getString("ssid", "").length() > 0; }

// One join to check the network, bounded; Wi-Fi is off again afterwards either way.
bool netHomeSet(const char *s, const char *p) {
  prefsOpen();
  netStop();
  WiFi.mode(WIFI_STA);
  WiFi.begin(s, p);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < CHECK_MS) delay(100);
  bool ok = WiFi.status() == WL_CONNECTED;
  WiFi.disconnect(true); WiFi.mode(WIFI_OFF);
  Serial.printf("StoryPin: [net] wifi check=%s ms=%u\n", ok ? "joined" : "failed", (unsigned)(millis() - t0));
  if (ok) { np.putString("ssid", s); np.putString("pass", p); }
  return ok;
}

void netHomeForget() { prefsOpen(); np.remove("ssid"); np.remove("pass"); Serial.println("StoryPin: [net] wifi=forgotten"); }
