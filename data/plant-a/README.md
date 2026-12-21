# Plant A data

**Source.** One induction foundry. Its identity is withheld at the plant's request; it is called "Plant A" here. One coreless induction furnace, rated 550 kW, 415 V, 500 kg (plant-stated).

**Window** (taken from the files):

| File | Covers |
|---|---|
| `02_Heat_Log_27-29Nov2026.csv` | 29 heats, H-2411-87 to H-2411-115, 27-11-2026 06:42 to 29-11-2026 05:35 |
| `Heat_Log_29Nov-06Dec2026.csv` | 99 heats, H-2411-116 to H-2411-214, 29-11-2026 05:30 to **07-12-2026** 10:54 (the file name says 06 Dec) |
| `03_Analyzer_CSV_Fluke435_27-29Nov2026_RAW.csv` | 2,846 one-minute rows, 27-11-2026 06:15 to 29-11-2026 05:40 |

**Consent.** The plant's written consent allows:

> "anonymised energy and heat figures for your student project, competition entry and open-source prototype"

and says:

> "Plant name, my name, contact details and any photos with signage or faces must not appear in anything published."

The consent message is dated **29 Nov 2026** (`01_Plant_Reply_WhatsApp.txt`, headed 11:42 IST), after the run it describes ended.

**Note on the date.** The first copies of the message and of the facts file supplied to this project were dated 28 Nov 2026. The project owner states that this was the plant's mistake and that the plant then sent the copies here, dated 29 Nov. Each differs from the first copy by that one character. Neither was checked independently against the original message.

**Second heat log.** The later log runs to 7 Dec, after that message. The project owner states that the plant has also given its OK for it; no written copy of that OK is in this repository.

**An earlier, separate log.** In October 2024 the same foundry supplied a shorter shift log. It is not part of this data set and is never pooled with the 128 heats here.

## Labels

- **Heat logs: PLANT-REPORTED, anonymised, unaudited.**
- **Analyzer series: MEASURED (plant meter, unaudited).**

## Scale note

The plant states that its electrician entered a current scale factor of **1.5** on the Fluke on 27 Nov, so raw analyzer current, power and energy must be divided by 1.5 (about x0.6667). **This is plant-stated and unverified.** An earlier version of the analyzer notes, and the consent message, give a probe ratio of 1:1 and mention no scale factor; the file here is the later version that states it. **The raw file is untouched** (renamed only to add `_RAW`). The Studio applies the factor to a copy after loading and says so wherever scaled values appear.

## Questions a reviewer may ask

**Is the 1.5 factor justified, when the consent message says "1:1"?** The 1:1 in the message is the probe ratio. The 1.5 is a separate analyzer setting, stated by the plant later. What the files themselves show: on each of the 28 full heats the raw analyzer energy is **1.47 to 1.57 times** the panel meter's, and after x0.6667 the per-heat difference averages **+0.9%** (mean absolute **1.4%**). This shows a steady offset of about 1.5 between the two instruments. By itself it does not show which one is right or what caused it.

**Why is the current so far below the plant's 780-810 A?** After the factor the peak is about **296 kW**, about **440 A** derived from kVA and voltage, which is **54%** of rated power. 780-810 A at 415 V and power factor 0.93 works out to about **520-540 kW**, close to the furnace's 550 kW rating, so the plant's figure reads as a full-power number. The window has no full-load period. Without the factor the raw peak would be about **659 A**, still short of 780 A, so there is a gap either way, though a smaller one.

**How good is the log?** Seven heats have time-order anomalies: H-137, H-151, H-176, H-190 and H-202 start before the previous heat's tap, and H-115 and H-116 overlap each other across the two logs. The later log also has eight gaps of **5.3 to 12.9 hours** before early-morning heats, while the 27-29 Nov log runs through the night. The plant's summary calls the later period continuous operation; this difference is not explained.

## Time anomalies

Heats **H-115, H-116, H-137, H-151, H-176, H-190 and H-202** have time-order anomalies in the plant's log. Their energy values are unaffected and are included in every energy and intensity total. Time-based statistics for them are unreliable, so they are left out of duration and gap statistics only.

The later log also has gaps of about 5 to 13 hours before H-124, H-135, H-148, H-163, H-174, H-186, H-201 and H-212. These are in the log as supplied and are not removed.

## Feeder current and cables

The 780-810 A full-load feeder current quoted in the facts file and the cable notes (and the 750-810 A "operating band" in the cable notes) is a **plant-stated nameplate value, NOT measured**. The analyzer window did not capture a sustained full-load period: after the scale factor, current derived from kVA and voltage is at most about 440 A. Cable and busbar details are as **photographed** or **seen** by the plant; no photos are in this repository.

## What is here, and what is not

Every file in this folder except this README and `SHA256SUMS` is exactly as supplied, byte for byte (`SHA256SUMS`, checked by `studio/test_plant.js`). Not included: the plant's one-page report (it makes a feeder-current claim the data does not support), a spreadsheet copy of the logs, the cover note, the photo list and the original archive. The documents here refer to some of those.

The Studio's nine data checks only flag inconsistencies. **They do not prove that the data is genuine.** A summary computed from these files is in [`docs/plant-a-pilot-report.html`](../../docs/plant-a-pilot-report.html).
