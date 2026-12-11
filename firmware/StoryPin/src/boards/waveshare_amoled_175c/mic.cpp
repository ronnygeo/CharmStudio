#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
#include "../../hal/charm_hal.h"
#include <Wire.h>

static bool micStart(uint8_t g);

static const uint8_t ADDR = 0x40;
static bool on = false;

static bool wr(uint8_t reg, uint8_t v) { Wire.beginTransmission(ADDR); Wire.write(reg); Wire.write(v); return Wire.endTransmission() == 0; }
static uint8_t rd(uint8_t reg) {
  Wire.beginTransmission(ADDR); Wire.write(reg); Wire.endTransmission(false);
  Wire.requestFrom(ADDR, (uint8_t)1);
  return Wire.available() ? Wire.read() : 0xFF;
}
static void upd(uint8_t reg, uint8_t mask, uint8_t v) { wr(reg, (rd(reg) & ~mask) | (v & mask)); }

// GOT: a register read is two bus calls, and the touch task's reads slipped in between: every read came back
// 0xFF and the read-modify-writes left the chip misconfigured. Touch and IMU wait while this runs.
static bool hold(bool h) { i2cHold = h; if (h) delay(30); return true; }

bool halMicOn(uint8_t g) {
  if (on) return true;
  hold(true);
  bool r = micStart(g);
  hold(false);
  return r;
}

static bool micStart(uint8_t g) {
  if (!wr(0x00, 0xFF)) { Serial.println("StoryPin: [mic] es7210=no-ack"); return false; }   // reset
  wr(0x00, 0x32);
  wr(0x09, 0x30); wr(0x0A, 0x30);                  // chip / power-on state cycles
  wr(0x23, 0x2A); wr(0x22, 0x0A); wr(0x20, 0x0A); wr(0x21, 0x2A);   // HPFs
  upd(0x08, 0x01, 0x00);                           // slave: the codec's I2S clocks it
  wr(0x40, 0x43);                                  // analog 3.3 V
  wr(0x41, 0x70); wr(0x42, 0x70);                  // mic bias 2.87 V
  wr(0x07, 0x20);                                  // OSR 32
  wr(0x02, 0xC1); wr(0x04, 0x01); wr(0x05, 0x00);  // MCLK 4.096 MHz → LRCK 16 kHz
  wr(0x11, 0x60); wr(0x12, 0x00);                  // I2S 16-bit: mic 1 left, mic 2 right
  for (uint8_t r = 0x43; r <= 0x46; r++) upd(r, 0x10, 0x00);
  wr(0x4B, 0xFF); wr(0x4C, 0xFF);
  upd(0x01, 0x0B, 0x00); wr(0x4B, 0x00);
  upd(0x43, 0x10, 0x10); upd(0x44, 0x10, 0x10);
  wr(0x01, 0x00);
  wr(0x06, 0x00);                                  // power up
  wr(0x47, 0x08); wr(0x48, 0x08); wr(0x49, 0x08); wr(0x4A, 0x08);
  wr(0x40, 0x43);
  wr(0x00, 0x71); wr(0x00, 0x41);                  // start
  g = min(g, (uint8_t)14);
  upd(0x43, 0x0F, g); upd(0x44, 0x0F, g);
  on = true;
  uint8_t a = rd(0x3D), b = rd(0x3E);
  Serial.printf("StoryPin: [mic] on es7210 id=%02x%02x gain=%u\n", a, b, g);
  if (a == 0xFF && b == 0xFF) { on = false; Serial.println("StoryPin: [mic] reads failed: mics off"); return false; }
  return true;
}

void halMicOff() {
  if (!on) return;
  hold(true);
  wr(0x06, 0xFF);                                  // power down
  wr(0x4B, 0xFF); wr(0x4C, 0xFF);                  // mic bias off
  wr(0x01, 0x7F);                                  // its clocks off
  hold(false);
  on = false;
  Serial.println("StoryPin: [mic] off");
}
#endif  // CHARM_BOARD_WAVESHARE_175C
