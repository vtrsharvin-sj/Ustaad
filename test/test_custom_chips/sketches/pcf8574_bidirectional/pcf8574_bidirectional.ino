// Arduino Uno integration test fixture. Serial output comes from the I2C bus.
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  const uint8_t expander = 0x27;
  const uint8_t patterns[] = {0xaa, 0x55, 0xff};
  for (uint8_t value : patterns) {
    Wire.beginTransmission(expander);
    Wire.write(value);
    if (Wire.endTransmission() != 0) return;
    if (Wire.requestFrom(expander, (uint8_t)1) == 1) Serial.write(Wire.read());
  }
}

void loop() {}
