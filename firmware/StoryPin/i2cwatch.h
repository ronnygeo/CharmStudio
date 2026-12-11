// Diagnosis: any I2C job slower than 300 ms is logged with its owner and its start/end times, so a bus-lock wait
// (two owners stalling over the same span) can be told from a chip that holds the bus.
#pragma once
#include <Arduino.h>

struct I2cWatch {
  const char *who; uint32_t t0;
  explicit I2cWatch(const char *w) : who(w), t0(millis()) {}
  ~I2cWatch() { uint32_t ms = millis() - t0; if (ms > 300) Serial.printf("StoryPin: [i2c] slow who=%s ms=%u from=%u to=%u\n", who, (unsigned)ms, (unsigned)t0, (unsigned)millis()); }
};
