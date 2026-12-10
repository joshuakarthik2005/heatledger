# Safety (read before powering anything)

- The PZEM-004T v3 is connected to 230 V mains. Build it inside an insulated enclosure with cable glands, a fuse or MCB on the live conductor, and no exposed mains terminals. Have someone competent check the wiring before the first power-up.
- Clamp the CT around ONE insulated conductor (the live of the test load). Never clamp the whole cable (live and neutral together): the reading will be zero.
- Never open-circuit a CT that is carrying load current if it is a current-output type. The module's CT is the voltage-output kind that comes with it, but do not modify it.
- Test loads under 3.7 kW (the reference plug-in meter is rated 16 A). Use a kettle or heater, never a motor or anything with a large start-up current for the first runs.
- Do NOT connect this node to a furnace feeder or any three-phase supply. For plant data use the plant's electrician and a purpose-rated analyzer.
- Keep the ESP32 (USB powered, 5 V) away from the mains-side terminals; the PZEM serial side is optically isolated but only if wired as documented.
- Mains work is dangerous. If you are not trained, ask a licensed electrician to do the mains connections.
