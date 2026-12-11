#include "ble.h"
#include <BLEDevice.h>
#include <BLESecurity.h>
#include <BLEServer.h>
#include <host/ble_gap.h>
#include <host/ble_gatt.h>

static const char *SVC = "deb240e4-5429-4c07-a4e2-4fbbbcaaac39";
static const char *UUID_STATUS = "deb240e4-5429-4c07-0001-4fbbbcaaac39";
static const char *UUID_COMMAND = "deb240e4-5429-4c07-0002-4fbbbcaaac39";
static const char *UUID_REPLY = "deb240e4-5429-4c07-0003-4fbbbcaaac39";
static const char *UUID_NOW = "deb240e4-5429-4c07-0004-4fbbbcaaac39";   // §3 now playing

struct Line { char s[160]; };
static QueueHandle_t cmds = nullptr;
static BLECharacteristic *statusC = nullptr, *replyC = nullptr, *nowC = nullptr;
static volatile bool connected = false, advertising = false, pairingFlag = false, ready = false, wakeFlag = false;
static volatile uint16_t conn = BLE_HS_CONN_HANDLE_NONE;
static volatile uint16_t advSlow = 0;           // the interval advertising runs at (0.625 ms units); 0 = off
static volatile uint32_t passkey = 0;
static volatile uint16_t mtu = 23;              // the negotiated ATT MTU; notifies carry up to mtu - 3 bytes
static String lastStatus;

static void setPasskey(uint32_t k) { if (passkey != k) { passkey = k; pairingFlag = true; } }

// WHY: a bonded phone reconnects by encrypting with its stored keys, and the library's auth callback did not
// always run then, so a cached "secured" flag stayed false and every command was refused. Ask NimBLE instead.
static bool secureConn(uint16_t h, bool *enc = nullptr, bool *auth = nullptr, bool *bond = nullptr) {
  ble_gap_conn_desc d;
  if (h == BLE_HS_CONN_HANDLE_NONE || ble_gap_conn_find(h, &d) != 0) { if (enc) *enc = false; if (auth) *auth = false; if (bond) *bond = false; return false; }
  if (enc) *enc = d.sec_state.encrypted;
  if (auth) *auth = d.sec_state.authenticated;
  if (bond) *bond = d.sec_state.bonded;
  return d.sec_state.encrypted && d.sec_state.authenticated;
}
static bool secured() { return connected && secureConn(conn); }

class ServerCb : public BLEServerCallbacks {
  void onConnect(BLEServer *, ble_gap_conn_desc *d) override {
    connected = true; advertising = false; advSlow = 0; conn = d->conn_handle;
    Serial.printf("StoryPin: [ble] connected handle=%u bonded=%d\n", d->conn_handle, d->sec_state.bonded);
  }
  void onDisconnect(BLEServer *, ble_gap_conn_desc *d) override {
    connected = false; advertising = false; advSlow = 0; mtu = 23; conn = BLE_HS_CONN_HANDLE_NONE;
    setPasskey(0);
    Serial.printf("StoryPin: [ble] disconnected handle=%u\n", d->conn_handle);
  }
  void onMtuChanged(BLEServer *, ble_gap_conn_desc *, uint16_t m) override { mtu = m; Serial.printf("StoryPin: [ble] mtu=%u\n", m); }
};

class SecurityCb : public BLESecurityCallbacks {
  uint32_t onPassKeyRequest() override { return 0; }      // DisplayOnly: never asked
  void onPassKeyNotify(uint32_t k) override {
    Serial.println("StoryPin: [sec] passkey shown on screen");
    setPasskey(k ? k : 1);
  }
  bool onSecurityRequest() override { return true; }
  bool onConfirmPIN(uint32_t) override { return false; }   // no Yes/No on the charm
  bool onAuthorizationRequest(uint16_t h, uint16_t, bool) override { return secureConn(h); }
  void onAuthenticationComplete(ble_gap_conn_desc *d) override {
    bool ok = d->sec_state.encrypted && d->sec_state.authenticated;
    setPasskey(0);
    if (ok && mtu < 185) ble_gattc_exchange_mtu(d->conn_handle, nullptr, nullptr);   // replies run past 20 bytes
    Serial.printf("StoryPin: [ble] auth encrypted=%d authenticated=%d bonded=%d key=%u\n", d->sec_state.encrypted,
                  d->sec_state.authenticated, d->sec_state.bonded, d->sec_state.key_size);
  }
};

// WHY: onWrite runs on the BLE host task; it only queues the line, loop() runs it. Every write is logged
// with the link's security as NimBLE has it, and only the first word (a wifi line carries a password).
class CommandCb : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c, ble_gap_conn_desc *d) override {
    String v = c->getValue();
    bool enc = false, auth = false, bond = false;
    bool ok = secureConn(d ? d->conn_handle : (uint16_t)conn, &enc, &auth, &bond);
    char word[16];
    size_t w = strcspn(v.c_str(), " \t\r\n");
    strlcpy(word, v.c_str(), min(w + 1, sizeof word));
    const char *result = !ok ? "refused=unsecured" : nullptr;
    Line l;
    if (ok) {
      strlcpy(l.s, v.c_str(), sizeof l.s);
      for (char *p = l.s; *p; p++) if (*p == '\r' || *p == '\n') { *p = 0; break; }
      result = xQueueSend(cmds, &l, 0) == pdTRUE ? "queued" : "dropped=queue full";
    }
    Serial.printf("StoryPin: [ble] write cmd=%s len=%u encrypted=%d authenticated=%d bonded=%d %s\n", word, (unsigned)v.length(), enc, auth,
                  bond, result);
  }
};

// The result of every notify, from the library (status and reply).
class NotifyCb : public BLECharacteristicCallbacks {
  void onStatus(BLECharacteristic *c, Status s, uint32_t code) override {
    static const char *NAME[] = {"sent-indicate", "sent", "indicate-disabled", "notify-disabled", "gatt-error", "no-client", "no-subscriber",
                                 "indicate-timeout", "indicate-failed"};
    Serial.printf("StoryPin: [ble] notify %s=%s code=%lu\n", c == statusC ? "status" : "reply", (unsigned)s < 9 ? NAME[s] : "?",
                  (unsigned long)code);
  }
};

// Every security step NimBLE takes, logged from its own events (a listener beside the library's handler).
static ble_gap_event_listener secListener;
static int onGap(struct ble_gap_event *e, void *) {
  ble_gap_conn_desc d;
  switch (e->type) {
    case BLE_GAP_EVENT_CONNECT: Serial.printf("StoryPin: [sec] connect status=%d\n", e->connect.status); break;
    case BLE_GAP_EVENT_DISCONNECT: Serial.printf("StoryPin: [sec] disconnect reason=0x%x\n", e->disconnect.reason); break;
    case BLE_GAP_EVENT_PASSKEY_ACTION:
      Serial.printf("StoryPin: [sec] passkey action=%d (1 oob, 2 input, 3 display, 4 numcmp)\n", e->passkey.params.action); break;
    case BLE_GAP_EVENT_ENC_CHANGE:
      if (ble_gap_conn_find(e->enc_change.conn_handle, &d) == 0)
        Serial.printf("StoryPin: [sec] enc_change status=%d encrypted=%d authenticated=%d bonded=%d key=%u%s\n", e->enc_change.status,
                      d.sec_state.encrypted, d.sec_state.authenticated, d.sec_state.bonded, d.sec_state.key_size,
                      e->enc_change.status == 0 && d.sec_state.bonded ? " bond=stored" : "");
      else Serial.printf("StoryPin: [sec] enc_change status=%d\n", e->enc_change.status);
      if (e->enc_change.status == 0 && ble_gap_conn_find(e->enc_change.conn_handle, &d) == 0 && d.sec_state.bonded) wakeFlag = true;
      break;
    case BLE_GAP_EVENT_REPEAT_PAIRING: Serial.println("StoryPin: [sec] repeat pairing: old bond dropped, pairing again"); break;
    case BLE_GAP_EVENT_IDENTITY_RESOLVED: Serial.println("StoryPin: [sec] identity resolved"); break;
    case BLE_GAP_EVENT_PARING_COMPLETE: Serial.printf("StoryPin: [sec] pairing complete status=%d\n", e->pairing_complete.status); break;
    case BLE_GAP_EVENT_SUBSCRIBE:
      Serial.printf("StoryPin: [sec] subscribe attr=%u notify=%d reason=%d\n", e->subscribe.attr_handle, e->subscribe.cur_notify, e->subscribe.reason); break;
    default: break;
  }
  return 0;
}

bool bleBegin() {
  cmds = xQueueCreate(6, sizeof(Line));
  if (!cmds || !BLEDevice::init("StoryCharm")) { Serial.println("StoryPin: [ble] init=failed"); return false; }
  BLESecurity *sec = new BLESecurity();
  sec->setPassKey(false);                                  // random, new for every pairing
  sec->regenPassKeyOnConnect(true);
  sec->setForceAuthentication(true);                     // the charm asks to pair as soon as a phone connects
  sec->setCapability(ESP_IO_CAP_OUT);                      // DisplayOnly
  sec->setAuthenticationMode(true, true, true);            // bond, MITM, Secure Connections only
  BLEDevice::setSecurityCallbacks(new SecurityCb());
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCb());
  server->advertiseOnDisconnect(false);                   // loop() decides (awake only)
  BLEService *svc = server->createService(SVC);
  const uint32_t R = BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_READ_ENC | BLECharacteristic::PROPERTY_READ_AUTHEN;
  const uint32_t W = BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_ENC | BLECharacteristic::PROPERTY_WRITE_AUTHEN;
  Serial.printf("StoryPin: [sec] flags read=0x%04lx write=0x%04lx iocap=%d bond=1 mitm=1 sc=1 force-on-connect=1\n",
                (unsigned long)R, (unsigned long)W, ESP_IO_CAP_OUT);
  ble_gap_event_listener_register(&secListener, onGap, nullptr);
  statusC = svc->createCharacteristic(UUID_STATUS, R | BLECharacteristic::PROPERTY_NOTIFY);
  BLECharacteristic *cmd = svc->createCharacteristic(UUID_COMMAND, W);
  replyC = svc->createCharacteristic(UUID_REPLY, R | BLECharacteristic::PROPERTY_NOTIFY);
  nowC = svc->createCharacteristic(UUID_NOW, R | BLECharacteristic::PROPERTY_NOTIFY);
  nowC->setAccessPermissions(ESP_GATT_PERM_READ_ENC_MITM);
  nowC->setCallbacks(new NotifyCb());
  nowC->setValue("{}");
  statusC->setAccessPermissions(ESP_GATT_PERM_READ_ENC_MITM);   // ignored by NimBLE, kept for Bluedroid builds
  cmd->setAccessPermissions(ESP_GATT_PERM_WRITE_ENC_MITM);
  replyC->setAccessPermissions(ESP_GATT_PERM_READ_ENC_MITM);
  cmd->setCallbacks(new CommandCb());
  statusC->setCallbacks(new NotifyCb());
  replyC->setCallbacks(new NotifyCb());
  statusC->setValue("{}");
  replyC->setValue("");
  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SVC);
  adv->setScanResponse(true);                             // the name goes in the scan response
  ready = true;
  Serial.printf("StoryPin: [ble] ready stack=%s heap=%u adv=awake 200-400ms dark 1000ms connected off\n", BLEDevice::getBLEStackString().c_str(),
                (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  return true;
}

// Always findable while unconnected: 200-400 ms while the screen is on, 1 s while it is dark (kinder to the cell).
void bleLoop(bool awake) {
  if (!ready) return;
  uint16_t want = connected ? 0 : awake ? 320 : 1600;
  if (want == advSlow) return;
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  if (advertising) { BLEDevice::stopAdvertising(); advertising = false; }
  if (want) {
    adv->setMinInterval(want);
    adv->setMaxInterval(awake ? 640 : 1600);
    BLEDevice::startAdvertising();
    advertising = true;
  }
  advSlow = want;
  Serial.printf("StoryPin: [ble] advertising=%s interval=%ums\n", want ? "on" : "off", (unsigned)(want * 5 / 8));
}

bool bleWakeRequested() { bool w = wakeFlag; wakeFlag = false; return w; }

bool bleNextCommand(char *out, size_t n) {
  Line l;
  if (!cmds || xQueueReceive(cmds, &l, 0) != pdTRUE) return false;
  strlcpy(out, l.s, n);
  return true;
}

void bleReply(const char *line, bool secret) {
  if (!ready) return;
  replyC->setValue(line);
  size_t len = strlen(line);
  if (connected && secured()) replyC->notify();
  else if (connected) Serial.println("StoryPin: [ble] notify reply=held unsecured");
  if (connected && len > (size_t)(mtu - 3)) Serial.printf("StoryPin: [ble] reply truncated len=%u mtu=%u\n", (unsigned)len, mtu);
  if (secret) {                                   // the shape, with the password and PIN starred out
    char m[200];
    strlcpy(m, line, sizeof m);
    for (const char *k : {"\"pass\":\"", "\"pin\":\""})
      for (char *p = strstr(m, k); p; p = nullptr) for (p += strlen(k); *p && *p != '"'; p++) *p = '*';
    Serial.printf("StoryPin: [ble] reply=\"%s\" len=%u mtu=%u\n", m, (unsigned)len, mtu);
  }
  else Serial.printf("StoryPin: [ble] reply=\"%s\"\n", line);
}

void bleStatus(const char *json) {
  if (!ready || lastStatus == json) return;
  lastStatus = json;
  statusC->setValue(json);
  if (connected && secured()) statusC->notify();
}

void bleNow(const char *json) {
  if (!ready) return;
  nowC->setValue(json);
  if (connected && secured()) nowC->notify();
}

bool bleLinked() { return ready && connected && secured(); }

uint32_t blePasskey() { return passkey; }
bool blePairingChanged() { bool c = pairingFlag; pairingFlag = false; return c; }

void bleLog() {
  bool enc, auth, bond;
  secureConn(conn, &enc, &auth, &bond);
  Serial.printf("StoryPin: [ble] ready=%d advertising=%d interval=%ums connected=%d encrypted=%d authenticated=%d bonded=%d mtu=%u heap=%u\n",
                ready, advertising, (unsigned)(advSlow * 5 / 8), connected, enc, auth, bond, mtu,
                (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  Serial.printf("StoryPin: [ble] status=%s\n", lastStatus.c_str());
}
