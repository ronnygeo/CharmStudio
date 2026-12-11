#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
// The CO5300 466 x 466 AMOLED (QSPI) and the CST9217 touch (I2C): the Charm screen natively, no scaling.
#include "../../hal/charm_hal.h"
#include "pins.h"
#include <Wire.h>
#include "SensorLib.h"
#include "touch/TouchDrvCST92xx.h"
#include <driver/rtc_io.h>

int powerKeyReg();                                 // power.cpp

static Arduino_DataBus *bus = new Arduino_ESP32QSPI(LCD_CS, LCD_SCLK, LCD_SDIO0, LCD_SDIO1, LCD_SDIO2, LCD_SDIO3);
// The 6 is the panel's column offset, as in Waveshare's examples.
static Arduino_CO5300 *panel = new Arduino_CO5300(bus, LCD_RESET, 0, LCD_WIDTH, LCD_HEIGHT, 6, 0, 0, 0);
static TouchDrvCST92xx touch;

const HalCaps &halCaps() {
  static const HalCaps c = {"waveshare-esp32s3-amoled-175c", true, true, true, true, true};
  return c;
}

void halBegin() {
  Wire.begin(IIC_SDA, IIC_SCL);
  // GOT: SensorLib reads a reply with Stream::readBytes, which waits the stream's timeout (1000 ms by default) for
  // bytes a failed read never brings. The touch chip skips a reply as a finger lands, so every touch after a pause
  // froze the touch task for a second: taps came a second late, a rub lost its first second. 4 ms is plenty.
  Wire.setTimeout(4);
}

Arduino_GFX *halScreen() { return panel; }
bool halScreenBegin() {
  gpio_hold_dis((gpio_num_t)LCD_RESET);            // held low through a deep sleep (halScreenSleep)
  if (!panel->begin()) return false;
  panel->setBrightness(0);
  return true;
}
void halScreenBrightness(uint8_t level) { panel->setBrightness(level); }
void halScreenPower(bool on) { if (on) panel->displayOn(); else panel->displayOff(); }
// GOT: "Bye bye" stayed lit through the deep sleep after DISPOFF + SLPIN. So the frame goes black first and the
// panel is held in reset while it sleeps; halScreenBegin lets the reset go before the panel starts.
void halScreenSleep() {
  panel->setBrightness(0);
  panel->fillScreen(RGB565_BLACK);
  panel->displayOff();
  pinMode(LCD_RESET, OUTPUT); digitalWrite(LCD_RESET, LOW);
  gpio_hold_en((gpio_num_t)LCD_RESET);
}

bool halTouchBegin() {
  touch.setPins(TP_RST, TP_INT);
  if (!touch.begin(Wire, 0x5A, IIC_SDA, IIC_SCL)) return false;
  touch.reset();
  touch.setMaxCoordinates(LCD_WIDTH, LCD_HEIGHT);
  touch.setMirrorXY(true, true);
  return true;
}
int halTouchRead(int16_t *x, int16_t *y, int max) { return touch.getPoint(x, y, max); }
void halTouchSleep() { touch.sleep(); }

void halDiag(Print &out) {
  out.printf("StoryPin: [diag] board=%s gpio0=%d gpio3=%d (idle: gpio0 high, gpio3 low) pwrkey=0x%02x\n", halCaps().name,
             digitalRead(PIN_KEY_SMALL), digitalRead(PIN_KEY_BIG), powerKeyReg());
}
bool halCommand(const String &s) {
  if (!s.startsWith("Xi2c")) return false;         // tests: which chips answer on the shared I2C bus
  i2cHold = true; delay(30);
  String found;
  for (int a = 8; a < 0x78; a++) { Wire.beginTransmission(a); if (Wire.endTransmission() == 0) { char b[8]; snprintf(b, sizeof b, " 0x%02x", a); found += b; } }
  i2cHold = false;
  Wire.beginTransmission(0x34); Wire.write(0x03); int e = Wire.endTransmission(false); int got = Wire.requestFrom(0x34, 1); int id = got ? Wire.read() : -1;
  Serial.printf("StoryPin: [i2c] answer:%s axp-id e=%d got=%d id=0x%02x\n", found.c_str(), e, got, id & 0xff);
  return true;
}
#endif  // CHARM_BOARD_WAVESHARE_175C
