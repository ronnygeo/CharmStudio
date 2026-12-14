#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
// The AXP2101: the power key's hard off, the charger, the fuel gauge and its ADCs. The cell is a 500 mAh
// 3.7 V LiPo (4.2 V full). Values and their reasons: BATTERY.md.
#include "../../hal/charm_hal.h"
#include "pins.h"
#include "../../../i2cwatch.h"
#include <Wire.h>
#include "XPowersLib.h"
#include <Preferences.h>
#include "../../../blackbox.h"

static XPowersPMU power;
static bool powerOk = false;
static int onSrc = -1, offSrc = -1;
static char startLog[160], chargerLog[160];   // WHY: the boot log is gone before USB opens; "S" reprints

// The AXP2101's own record of what last turned it on and off, as names ("key+vbus", "vsys-under").
static void bits(char *out, size_t n, int v, const char *const *names, int count) {
  out[0] = 0;
  if (v < 0) { strlcpy(out, "?", n); return; }
  for (int i = 0; i < count; i++)
    if (v & (1 << i)) { if (out[0]) strlcat(out, "+", n); strlcat(out, names[i], n); }
  if (!out[0]) strlcpy(out, "none", n);
}

static bool byCharger = false;
bool halPowerStartedByCharger() { return byCharger; }

void halPowerStartLine(const char *reset, const char *wake) {
  static const char *const ON[] = {"key", "irq", "vbus", "charge", "batt", "en"};
  static const char *const OFF[] = {"key-hold", "soft", "en-low", "vsys-under", "vbus-over", "dcdc-under", "dcdc-over", "hot"};
  char on[48], off[64];
  bits(on, sizeof on, onSrc, ON, 6);
  bits(off, sizeof off, offSrc, OFF, 8);
  Preferences f;                                   // WHY: the chip records a firmware off as key-hold; NVS tells them apart
  bool fwoff = false;
  if (f.begin("pwr", false)) { if (f.getBool("fwoff", false)) { fwoff = true; strlcpy(off, "firmware", sizeof off); f.putBool("fwoff", false); } f.end(); }
  // It was switched off, then the charger switched it on (the chip starts on USB by itself): that is not "on".
  byCharger = fwoff && onSrc >= 0 && (onSrc & 0x0C) && !(onSrc & 0x01);   // vbus or charge, and no key
  int mv = powerOk ? power.getBattVoltage() : -1;
  snprintf(startLog, sizeof startLog, "StoryPin: [start] reset=%s wake=%s on=%s off=%s vbus=%d mv=%d", reset, wake, on, off,
           powerOk ? power.isVbusIn() : -1, mv);
  bbNote("%s", startLog + 10);                    // "[start] ...": kept in the black box too
}

// WHY: a sagging cell browns the chip out as the radio and screen come up, then it restarts, forever.
bool halPowerTooLowToStart() {
  if (!powerOk || power.isVbusIn() || !power.isBatteryConnect()) return false;
  uint16_t mv = power.getBattVoltage();
  bool low = mv > 0 && mv < 3500;
  Serial.printf("StoryPin: [power] start check mv=%u floor=3500 low=%d\n", mv, low);
  return low;
}

static int ccMilliamps(uint8_t i) { return i < 4 ? 0 : i <= 8 ? 100 + (i - 4) * 25 : 300 + (i - 9) * 100; }
static const char *chargeVolts(uint8_t v) {
  static const char *V[] = {"?", "4.00", "4.10", "4.20", "4.35", "4.40"};
  return v < 6 ? V[v] : "?";
}

// The charger's settings read back from the chip now (not what was asked), for the boot log and "S".
static void chargerRead() {
  snprintf(chargerLog, sizeof chargerLog, "StoryPin: [power] charger readback target=%sV cc=%dmA pre=%dmA term=%dmA warn=%u%% off=%u%% vsysOff=%umV ts=off",
                chargeVolts(power.getChargeTargetVoltage()), ccMilliamps(power.getChargerConstantCurr()), (int)power.getPrechargeCurr() * 25,
                (int)power.getChargerTerminationCurr() * 25, power.getLowBatWarnThreshold() + 5, power.getLowBatShutdownThreshold(),
                power.getSysPowerDownVoltage());
}

static void powerTask(void *);
bool halPowerReady() { return powerOk; }
static char railLine[160];
static void railsLog() {                          // which of the chip's outputs are on (S prints it again)
  snprintf(railLine, sizeof railLine, "StoryPin: [power] rails dc1=%d dc2=%d dc3=%d dc4=%d dc5=%d aldo1=%d aldo2=%d aldo3=%d aldo4=%d bldo1=%d bldo2=%d cpus=%d dldo1=%d dldo2=%d",
    power.isEnableDC1(), power.isEnableDC2(), power.isEnableDC3(), power.isEnableDC4(), power.isEnableDC5(), power.isEnableALDO1(), power.isEnableALDO2(),
    power.isEnableALDO3(), power.isEnableALDO4(), power.isEnableBLDO1(), power.isEnableBLDO2(), power.isEnableCPUSLDO(), power.isEnableDLDO1(), power.isEnableDLDO2());
}

bool halPowerBegin() {
  for (int k = 0; k < 5 && !powerOk; k++) {         // GOT (2026-11-26): once after a deep sleep the chip did not answer the first ask
    powerOk = power.begin(Wire, AXP2101_SLAVE_ADDRESS, IIC_SDA, IIC_SCL);   // GOT: the library turns TS measuring off here
    if (!powerOk) { Serial.printf("StoryPin: [power] chip=no-answer try=%d id=%d\n", k + 1, power.readRegister(0x03)); delay(20); }
  }
  if (!powerOk) { Serial.println("StoryPin: [power] chip=missing"); return false; }
  onSrc = power.readRegister(0x20);                // REF: AXP2101 PWRON_STATUS/PWROFF_STATUS, read before any write
  offSrc = power.readRegister(0x21);
  power.disableIRQ(XPOWERS_AXP2101_ALL_IRQ);       // the keys are read on GPIOs, not through the chip
  // v1.27: but the chip's own PWRON edges are polled (keys.cpp; its IRQ pin is not wired): GPIO 3 lies on battery.
  power.enableIRQ(XPOWERS_AXP2101_PKEY_NEGATIVE_IRQ | XPOWERS_AXP2101_PKEY_POSITIVE_IRQ);
  power.clearIrqStatus();
  power.setPowerKeyPressOnTime(XPOWERS_POWERON_2S);           // from fully off: a 2 s hold, the chip's longest (a tap no longer starts it)
  power.setPowerKeyPressOffTime(XPOWERS_POWEROFF_10S);        // the longest
  // WHY: the big key held 10 s is the way out of any stuck state (a hang, the ROM's USB download mode). GOT
  // (2026-12-01): as a restart it powered up with the small key still squeezed: GPIO 0 low at power-on is the
  // ROM's download mode (boot:0x23), a black charm. Now an off; a separate 2 s press of the big key starts it.
  power.enableLongPressShutdown(); power.setLongPressPowerOFF();
  int r22 = power.readRegister(0x22);              // REF: AXP2101 PWROFF_EN bit 1 long press acts, bit 0 = restart (0: off)
  Serial.printf("StoryPin: [power] key long-press=%s reg22=0x%02x time=10s\n", r22 < 0 ? "?" : (r22 & 3) == 2 ? "off" : "WRONG", r22 & 0xff);
  // The charger: 0.6C for the 500 mAh cell (BATTERY.md), with a heat guard; 4.2 V, never LiHV.
  power.setChargeTargetVoltage(XPOWERS_AXP2101_CHG_VOL_4V2);  // never 4V35/4V4: the cell is not LiHV
  power.setChargerConstantCurr(XPOWERS_AXP2101_CHG_CUR_300MA);   // 0.6C; the heat guard below drops it to 200 mA
  power.setPrechargeCurr(XPOWERS_AXP2101_PRECHARGE_25MA);
  power.setChargerTerminationCurr(XPOWERS_AXP2101_CHG_ITERM_25MA);
  power.enableCellbatteryCharge();
  power.enableGauge();
  power.enableBattDetection();
  power.enableBattVoltageMeasure();
  power.enableVbusVoltageMeasure();
  power.enableSystemVoltageMeasure();
  power.enableTemperatureMeasure();                // the chip's own die temperature
  power.setLowBatWarnThreshold(15);
  power.setLowBatShutdownThreshold(3);
  power.setSysPowerDownVoltage(3000);              // the chip's own backstop under the 3% shutdown
  // GOT (2026-11-26): switching off the "unused" rails (as Waveshare's example does) left this chip deaf at the very
  // start of the next boot; one of them matters (the bus pull-ups?). All back as the chip starts them; DC5 was off.
  power.setALDO1Voltage(3300); power.enableALDO1();
  power.enableDC2(); power.enableDC3(); power.enableDC4();
  power.enableALDO2(); power.enableALDO3(); power.enableALDO4(); power.enableBLDO1(); power.enableBLDO2();
  power.enableCPUSLDO(); power.enableDLDO1(); power.enableDLDO2();
  power.clearIrqStatus();
  chargerRead();
  Serial.println(chargerLog);
  railsLog();
  xTaskCreatePinnedToCore(powerTask, "power", 3072, nullptr, 1, nullptr, 0);
  return true;
}

// WHY: firmware updates only on USB power. A worn cell can read 50% and still collapse under Wi-Fi load,
// so no battery percentage is trusted. A cut during the transfer is harmless
// here (it lands in the spare slot); the risk is power failing during the restart and 15 s trial.
// GOT: the gauge sometimes answers -1 with a cell fitted (mv 4133): a resting-voltage estimate instead.
static int batteryPercent() {
  int p = power.getBatteryPercent();
  if (p >= 0 && p <= 100) return p;                // GOT: 171% for a moment as USB blinked; then the estimate
  uint16_t mv = power.getBattVoltage();
  if (mv <= 3000) return -1;                       // no cell (or one past the chip's own floor)
  static const uint16_t MV[] = {3300, 3500, 3600, 3700, 3800, 3900, 4000, 4100, 4200};
  static const uint8_t PC[] = {0, 5, 10, 30, 55, 70, 80, 92, 100};
  int est = 100;
  for (int i = 1; i < 9; i++)
    if (mv < MV[i]) { est = mv <= MV[0] ? 0 : PC[i - 1] + (PC[i] - PC[i - 1]) * (mv - MV[i - 1]) / (MV[i] - MV[i - 1]); break; }
  static int logged = -2;
  if (est != logged) { logged = est; Serial.printf("StoryPin: [power] gauge=%d mv=%u estimate=%d%%\n", p, mv, est); }
  return est;
}

// GOT (2026-12-14): on the shared I2C bus a read sometimes fails or comes back as garbage (STATUS1/2 0d/3f, then
// 20/15 again 5 ms later). One such "no USB" stopped a firmware update on a board with no cell at all, and made the
// keys forget a press. So one reading never moves the cable: a change needs five in a row that agree.
static int usbRead() {                            // 1 in, 0 out, -1 no answer
  int s1 = power.readRegister(0x00), s2 = power.readRegister(0x01);    // REF: AXP2101 STATUS1 bit 5 good, STATUS2 bit 3 absent
  return s1 < 0 || s2 < 0 ? -1 : (s1 & 0x20) && !(s2 & 0x08);
}
static bool usbIn() {
  static volatile bool last = true;
  bool was = last;
  for (int k = 0; k < 5; k++) {
    if (k) delay(3);
    if (usbRead() != !was) return was;             // the same as before, or no answer: nothing changed
  }
  return last = !was;
}

bool halPowerSafeForFirmware() {
  if (!powerOk) return true;                      // no power chip answering: nothing to judge by (USB bench)
  return usbIn();
}

// GOT: a touch read that hangs ~1 s holds the I2C bus, and every power read waiting behind it froze the frame
// loop (about once a minute). The chip is read on its own task every 5 s; everything else reads this copy.
struct Cache { bool vbus = true, charging = false; int pct = -1, mv = 0, chg = 0, vbusmv = 0, sysmv = 0, st = 5; float temp = 0; };
static volatile bool cacheOk = false;
static Cache pc;
static portMUX_TYPE pmx = portMUX_INITIALIZER_UNLOCKED;

// Heat guard: every ~30 s while charging, the AXP2101's die temperature (the board's NTC on TS is not read: TS
// measuring stays off, BATTERY.md). Over 45 °C: 200 mA; under 40 °C again: 300 mA.
static void chargeGuard(bool vbus, bool charging, float t) {
  static uint32_t at = 0;
  static int cc = 300;
  if (at && millis() - at < 30000) return;
  at = millis();
  if (!vbus || !charging) return;
  int want = cc == 300 && t > 45 ? 200 : cc == 200 && t < 40 ? 300 : cc;
  if (want == cc) return;
  cc = want;
  power.setChargerConstantCurr(cc == 300 ? XPOWERS_AXP2101_CHG_CUR_300MA : XPOWERS_AXP2101_CHG_CUR_200MA);
  Serial.printf("StoryPin: [charge] cc=%d temp=%.1f reason=%s readback=%dmA\n", cc, t, cc == 200 ? "hot" : "cool",
                ccMilliamps(power.getChargerConstantCurr()));
}

static void powerTask(void *) {
  for (;;) {
    Cache c;
    {
      I2cWatch w_("powerTask");
      c.vbus = usbIn(); c.charging = power.isCharging(); c.pct = batteryPercent(); c.mv = power.getBattVoltage();
      c.st = (int)power.getChargerStatus(); c.vbusmv = power.getVbusVoltage(); c.sysmv = power.getSystemVoltage(); c.temp = power.getTemperature();
    }
    c.chg = c.st == XPOWERS_AXP2101_CHG_DONE_STATE ? 2 : c.st == XPOWERS_AXP2101_CHG_STOP_STATE || !c.vbus ? 0 : 1;   // tri/pre/CC/CV: 1
    portENTER_CRITICAL(&pmx); pc = c; cacheOk = true; portEXIT_CRITICAL(&pmx);
    chargeGuard(c.vbus, c.charging, c.temp);
    vTaskDelay(pdMS_TO_TICKS(5000));                 // fewer bus turns: the touch chip hangs more when the bus is busy
  }
}

static volatile int fakePct = -1;               // tests (USB "Bpct N"): a level on battery, without draining the cell
void halPowerFake(int pct) { fakePct = pct; Serial.printf("StoryPin: [power] fake=%d%%\n", pct); }
static Cache now() {
  Cache c; portENTER_CRITICAL(&pmx); c = pc; portEXIT_CRITICAL(&pmx);
  if (fakePct >= 0) { c.pct = fakePct; c.vbus = false; c.charging = false; }
  return c;
}

void halBattery(int &percent, bool &usb) {
  percent = -1; usb = true;
  if (!powerOk || !cacheOk) return;
  Cache c = now();
  usb = c.vbus; percent = c.pct;                   // -1 when no cell is connected
}

void halPowerRead(int &percent, bool &vbus, bool &charging) {
  percent = -1; vbus = true; charging = false;
  if (!powerOk || !cacheOk) return;
  Cache c = now();
  vbus = c.vbus; charging = c.charging; percent = c.pct;
}

// Polled from loop(): the level every 10 s, a log line every 60 s while awake (and on the first call).
// EMPTY needs two readings in a row, so one bad gauge sample never switches the charm off.
PowerLevel halPowerPoll(bool awake) {
  static uint32_t at = 0, loggedAt = 0;
  static PowerLevel level = POWER_OK;
  static int emptyReads = 0;
  if (!powerOk || !cacheOk || (at && millis() - at < 10000)) return level;
  at = millis();
  Cache c = now();
  if (awake && (!loggedAt || millis() - loggedAt >= 60000)) {
    loggedAt = millis();
    Serial.printf("StoryPin: [power] bat=%d%% mv=%d charging=%d vbus=%d vbusmv=%d sysmv=%d chg=%d temp=%.1f\n", c.pct, c.mv, c.charging,
                  c.vbus, c.vbusmv, c.sysmv, c.st, c.temp);
  }
  // WHY the voltage too (v1.26): a gauge that read 0% once at 84% cut the power; only the big key starts it from there.
  emptyReads = (!c.vbus && c.pct >= 0 && c.pct <= 3 && c.mv > 0 && c.mv < 3500) ? emptyReads + 1 : 0;
  PowerLevel was = level;
  level = c.vbus || c.pct < 0 || c.pct >= 20 ? POWER_OK : emptyReads >= 2 ? POWER_EMPTY : POWER_LOW;   // §3b: low below 20%
  if (level != was) bbNote("[power] level=%s bat=%d%% mv=%d vbus=%d", level == POWER_OK ? "ok" : level == POWER_LOW ? "low" : "empty", c.pct, c.mv, c.vbus);
  return level;
}

void halPowerStats(int &mv, int &chg, int &tc) {
  mv = chg = tc = 0;
  if (!powerOk || !cacheOk) return;
  Cache c = now();
  mv = c.mv; chg = c.chg; tc = (int)lroundf(c.temp);
}

void halPowerLog() {
  Serial.println(railLine);
  if (startLog[0]) Serial.println(startLog);
  if (powerOk) { chargerRead(); Serial.println(chargerLog); }   // live, read from the chip now
  if (!powerOk) return;
  Serial.printf("StoryPin: [power] bat=%d%% gauge=%d mv=%u charging=%d chg=%d vbus=%d vbusmv=%u sysmv=%u\n", batteryPercent(),
                power.getBatteryPercent(), power.getBattVoltage(), power.isCharging(), (int)power.getChargerStatus(), power.isVbusIn(),
                power.getVbusVoltage(), power.getSystemVoltage());
}

void halPowerOff() {
  Preferences f;
  if (powerOk && f.begin("pwr", false)) { f.putBool("fwoff", true); f.end(); }
  bbNote("[power] shutdown off=firmware");
  Serial.flush();
  delay(50);
  if (powerOk) power.shutdown();
}

int powerKeyReg() { return powerOk ? power.readRegister(0x22) & 0xff : -1; }   // "S": 0x06 long press = off
bool halPowerUsbNow() { return powerOk && usbIn(); }   // the cable, read now (I2C)
int halKeyEdges(HalKey key) {                     // INTSTS2 (0x49): bit 1 PWRON pressed, bit 0 let go; read clears them
  if (key != HAL_KEY_BIG || !powerOk) return -1;
  int v = power.readRegister(0x49);
  if (v < 0) return -1;
  v &= 0x03;
  if (v) power.writeRegister(0x49, v);
  return v;
}
#endif  // CHARM_BOARD_WAVESHARE_175C
