#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27,16,2);

void setup() {
  Wire.begin();
  lcd.init();
  lcd.backlight();
  lcd.print("Hello");
  lcd.setCursor(0,1);
  lcd.print("World");
}
void loop() {}
