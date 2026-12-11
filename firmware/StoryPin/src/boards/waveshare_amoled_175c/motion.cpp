#include "../../../charm_board.h"
#ifdef CHARM_BOARD_WAVESHARE_175C
// The QMI8658 accelerometer.
#include "../../hal/charm_hal.h"
#include "pins.h"
#include <Wire.h>
#include "SensorQMI8658.hpp"

static SensorQMI8658 imu;
static bool ok = false;
static void configure() { imu.configAccelerometer(SensorQMI8658::ACC_RANGE_4G, SensorQMI8658::ACC_ODR_250Hz, SensorQMI8658::LPF_MODE_3); }

bool halMotionBegin() {
  ok = imu.begin(Wire, QMI8658_L_SLAVE_ADDRESS, IIC_SDA, IIC_SCL);
  if (ok) { configure(); imu.disableGyroscope(); }
  return ok;
}
void halMotionOn(bool on) { if (on) imu.enableAccelerometer(); else imu.disableAccelerometer(); }
bool halMotionRead(float &x, float &y, float &z) { return imu.getAccelerometer(x, y, z); }
void halMotionRestart() { imu.disableAccelerometer(); vTaskDelay(pdMS_TO_TICKS(30)); configure(); imu.enableAccelerometer(); }
void halMotionSleep() { if (ok) { imu.disableAccelerometer(); imu.disableGyroscope(); } }
#endif  // CHARM_BOARD_WAVESHARE_175C
