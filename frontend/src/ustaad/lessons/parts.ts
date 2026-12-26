// Shared part and wire building blocks used by the lesson data modules.

// Parts helpers
export const UNO  = { type:'wokwi-arduino-uno',  id:'arduino-uno',  x:0,   y:0,   properties:{} };
export const NANO = { type:'wokwi-arduino-nano',  id:'arduino-nano', x:0,   y:0,   properties:{} };
export const R220 = { type:'wokwi-resistor',      id:'r1',           x:320, y:100, properties:{value:'220'} };
export const LED  = { type:'wokwi-led',           id:'led1',         x:430, y:80,  properties:{color:'red'} };
export const BTN  = { type:'wokwi-pushbutton',    id:'btn1',         x:290, y:70,  properties:{} };
export const BUZ  = { type:'wokwi-buzzer',        id:'buz1',         x:300, y:80,  properties:{} };

// Solved LED circuit wires
export const W_LED = [
  {id:'w1',start:{componentId:'arduino-uno',pinName:'13'},end:{componentId:'r1',   pinName:'1'},color:'green',waypoints:[]},
  {id:'w2',start:{componentId:'r1',          pinName:'2'},end:{componentId:'led1', pinName:'A'},color:'green',waypoints:[]},
  {id:'w3',start:{componentId:'led1',         pinName:'C'},end:{componentId:'arduino-uno',pinName:'GND.1'},color:'black',waypoints:[]},
];

export const NTC_SNIPPET = '#define NTC_PIN A1\nconst float VCC = 5.0, SERIES_R = 10000.0, NOM_R = 10000.0;\nconst float B_COEFF = 3950.0, NOM_TEMP_K = 298.15;\n\nfloat readTempC() {\n  float v = analogRead(NTC_PIN) * (VCC / 1023.0);\n  float r = SERIES_R * v / (VCC - v);           // thermistor resistance\n  float st = log(r / NOM_R) / B_COEFF + 1.0 / NOM_TEMP_K;\n  return (1.0 / st) - 273.15;                    // Kelvin to Celsius\n}\n';
export const NTC_PART = (x:number,y:number) => ({type:'wokwi-ntc-temperature-sensor',id:'ntc1',x,y,properties:{temperature:'25'}});
export const NTC_WIRES = [
  {id:'wn1',start:{componentId:'arduino-nano',pinName:'5V'},end:{componentId:'ntc1',pinName:'VCC'},color:'red',waypoints:[]},
  {id:'wn2',start:{componentId:'arduino-nano',pinName:'GND.2'},end:{componentId:'ntc1',pinName:'GND'},color:'black',waypoints:[]},
  {id:'wn3',start:{componentId:'arduino-nano',pinName:'A1'},end:{componentId:'ntc1',pinName:'OUT'},color:'purple',waypoints:[]},
];
