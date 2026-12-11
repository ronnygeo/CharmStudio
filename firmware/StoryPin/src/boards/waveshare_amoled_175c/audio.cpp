#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
// The ES8311 codec to the onboard speaker (I2S out) and its amplifier pin; the ES7210 mics share the I2S bus (mic.cpp).
#include "../../hal/charm_hal.h"
#include "pins.h"
#include "ESP_I2S.h"
#include "es8311.h"
#include <driver/gpio.h>

static es8311_handle_t codec = nullptr;
static I2SClass i2s;

bool halAudioBegin(uint32_t rate) {
  gpio_hold_dis((gpio_num_t)PA);                  // held low through a deep sleep (halSleepHold)
  gpio_deep_sleep_hold_dis();
  pinMode(PA, OUTPUT);
  digitalWrite(PA, LOW);
  i2s.setPins(PIN_ES7210_BCLK, PIN_ES7210_LRCK, PIN_ES8311_DOUT, PIN_ES7210_DIN, PIN_ES7210_MCLK);
  if (!i2s.begin(I2S_MODE_STD, rate, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO, I2S_STD_SLOT_BOTH)) {
    Serial.println("StoryPin: [soundBegin] i2s=failed");
    return false;
  }
  es8311_handle_t es = es8311_create(0, ES8311_ADDRRES_0);
  const es8311_clock_config_t clk = { false, false, true, (int)(rate * 256), (int)rate };
  if (!es || es8311_init(es, &clk, ES8311_RESOLUTION_16, ES8311_RESOLUTION_16) != ESP_OK ||
      es8311_voice_volume_set(es, 70, NULL) != ESP_OK) {
    Serial.println("StoryPin: [soundBegin] es8311=failed");
    return false;
  }
  codec = es;
  return true;
}
size_t halAudioWrite(const void *data, size_t bytes) { return i2s.write((const uint8_t *)data, bytes); }
size_t halAudioRead(void *data, size_t bytes) { return i2s.readBytes((char *)data, bytes); }
void halAudioAmp(bool on) { digitalWrite(PA, on ? HIGH : LOW); }
bool halAudioAmpOn() { return digitalRead(PA); }
void halAudioVolume(int percent) {
  // WHY: the codec's 75 is 0 dB and anything above is digital gain that clips. The setting's 0-100 maps to 46-76,
  // so full volume is +1 dB: under the story files' -2 dB peaks.
  if (codec) es8311_voice_volume_set(codec, 46 + constrain(percent, 0, 100) * 30 / 100, NULL);
}
#endif  // CHARM_BOARD_WAVESHARE_175C
