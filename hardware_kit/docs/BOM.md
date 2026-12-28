# Bill of materials: HeatLedger planned metering node

Prices are INR including GST, read from the product pages on 8 Dec 2026 (stored copies); they change, so re-check when ordering.
Items marked "estimate" were not looked up.

| # | Item | Qty | Price | Source / note |
|---|---|---|---|---|
| 1 | ESP32 DevKit V1 (30-pin) | 1 | 405 | https://techiesms.com/product/esp32-development-board-doit-devkit-v1/ |
| 2 | Peacefair PZEM-004T v3 100 A energy module | 1 | 1,125 | https://robocraze.com/products/peacefair-pzem-004t-110v-220v-100a-smart-energy-meter . The page does not say whether the CT is included: pick a listing that says "with CT", or buy a 100 A split-core CT separately. |
| 3 | Plug-in socket power meter, 16 A, used as the independent reference | 1 | 1,449 | https://robu.in/product/amicisense-digital-socket-power-meter . No accuracy figure on the page: report results as "agreement with a consumer plug-in meter". |
| 4 | Insulated enclosure (IP-rated, for mains) | 1 | estimate 200-500 | not priced |
| 5 | MCB 6-10 A, or inline fuse holder + fuse, on the live | 1 | estimate 100-300 | not priced |
| 6 | Mains-rated cable, ferrules/connectors, cable glands | set | estimate 150-400 | not priced |
| 7 | Resistors 1k + 2k (divider on PZEM TX to ESP32 RX), or a 3.3 V level shifter | 1 | estimate 10-100 | not priced |
| 8 | USB cable + 5 V phone charger for the ESP32 | 1 | estimate 0-300 | may already be owned |

Priced items (1-3): 2,979. Estimated total with 4-8: about 3,500-4,500.
No furnace-scale cost is claimed from this kit: a 750-800 A feeder needs different probes and has no verified price.
