// Pico integration test fixture. Serial output comes from the I2C bus.
#include <Wire.h>

void setup() {
  Serial1.begin(115200);
  delay(100);
  Wire.setSDA(4);
  Wire.setSCL(5);
  Wire.begin();
  const uint8_t sensor = 0x76;
  const uint8_t registers[] = {0xd0, 0xf3}; // chip ID, status
  for (uint8_t reg : registers) {
    Wire.beginTransmission(sensor);
    Wire.write(reg);
    if (Wire.endTransmission() != 0) return;
    if (Wire.requestFrom(sensor, (uint8_t)1) == 1) Serial1.write(Wire.read());
  }
}

void loop() {}
