#include <Wire.h>
void setup() {
  Serial.begin(115200);
  Wire.begin(21,22);
  for (int i=0; i<5; ++i) {
    Wire.beginTransmission(0x27);
    Wire.write((uint8_t)i);
    Wire.endTransmission();
    delay(40);
  }
  Serial.println("DONE");
}
void loop() { delay(500); }
