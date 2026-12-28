// HeatLedger metering node: reads a PZEM-004T v3 once a second and serves the values as Modbus TCP
// input registers (see gateway/register_map.md). Status register 9 = 1 means the last PZEM read failed.
// STATUS: written for a planned build; NOT yet compiled or run on hardware by the author of this file.
#include <Arduino.h>
#include <WiFi.h>
#include <PZEM004Tv30.h>
#include <ModbusIP_ESP8266.h>
#include "config.h"

PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
ModbusIP mb;
uint32_t lastPoll = 0;

static void setU32(uint16_t addr, uint32_t v) { mb.Ireg(addr, (uint16_t)(v >> 16)); mb.Ireg(addr + 1, (uint16_t)(v & 0xFFFF)); }

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA); WiFi.setHostname(NODE_NAME); WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print('.'); }
  Serial.printf("\nIP %s\n", WiFi.localIP().toString().c_str());
  mb.server(502);
  for (uint16_t a = 0; a < 12; a++) mb.addIreg(a, 0);
  mb.Ireg(9, 1);  // stale until the first good read
}

void loop() {
  mb.task();
  if (millis() - lastPoll >= 1000) {
    lastPoll = millis();
    float v = pzem.voltage(), i = pzem.current(), p = pzem.power(), e = pzem.energy(), f = pzem.frequency(), pf = pzem.pf();  // e in kWh
    if (isnan(v) || isnan(i) || isnan(p) || isnan(e)) { mb.Ireg(9, 1); }
    else {
      mb.Ireg(0, (uint16_t)(v * 10)); setU32(1, (uint32_t)(i * 1000)); setU32(3, (uint32_t)(p * 10)); setU32(5, (uint32_t)(e * 1000));
      mb.Ireg(7, isnan(f) ? 0 : (uint16_t)(f * 10)); mb.Ireg(8, isnan(pf) ? 0 : (uint16_t)(pf * 100)); mb.Ireg(9, 0);
    }
    setU32(10, millis() / 1000);
  }
}
