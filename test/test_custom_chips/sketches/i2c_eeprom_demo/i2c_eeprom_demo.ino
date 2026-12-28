// Arduino Uno integration test fixture. Serial output comes from the I2C bus.
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  const uint8_t memory = 0x50;
  const uint8_t data[] = {0xaa, 0xbb, 0xcc, 0xdd};
  Wire.beginTransmission(memory);
  Wire.write((uint8_t)0);
  Wire.write(data, sizeof(data));
  if (Wire.endTransmission() != 0) return;
  delay(5);
  Wire.beginTransmission(memory);
  Wire.write((uint8_t)0);
  if (Wire.endTransmission() != 0) return;
  Wire.requestFrom(memory, (uint8_t)sizeof(data));
  while (Wire.available()) Serial.write(Wire.read());
}

void loop() {}
