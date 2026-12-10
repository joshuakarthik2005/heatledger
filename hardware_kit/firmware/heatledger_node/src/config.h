#pragma once
// Edit these three lines, then build and upload. Do not commit real credentials.
#define WIFI_SSID "your-wifi"
#define WIFI_PASS "your-password"
#define NODE_NAME "heatledger-node-1"
// PZEM-004T v3 serial: module TX -> ESP32 GPIO16 (RX2), module RX -> ESP32 GPIO17 (TX2), 5 V and GND from the ESP32 5V/VIN pin.
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
