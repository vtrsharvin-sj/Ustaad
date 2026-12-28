// Arduino Uno integration test fixture. Serial output comes from the I2C bus.
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  for (uint8_t address = 1; address < 127; ++address) {
    Wire.beginTransmission(address);
    if (Wire.endTransmission() == 0) Serial.write(address);
  }
  Serial.write(0xff);  // End of scan
}

void loop() {}
