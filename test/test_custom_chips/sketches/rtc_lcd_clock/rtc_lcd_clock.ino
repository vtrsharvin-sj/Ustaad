#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27,16,2);
void setup() {
  Wire.begin();
  lcd.init();
  lcd.backlight();
  lcd.print("Time:");
}
void loop() {
  Wire.beginTransmission(0x68);
  Wire.write((uint8_t)0);
  if (Wire.endTransmission() != 0 || Wire.requestFrom(0x68,3) != 3) return;
  uint8_t sec = Wire.read() & 0x7f;
  uint8_t minBCD = Wire.read();
  uint8_t hour = Wire.read() & 0x3f;
  char buf[9];
  snprintf(buf, sizeof(buf), "%02x:%02x:%02x", hour, minBCD, sec);
  lcd.setCursor(0,1);
  lcd.print(buf);
  delay(500);
}
