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

The consent message is dated **28 Nov 2026** (`01_Plant_Reply_WhatsApp.txt`, headed 11:42 IST). **That date does not fit the window it describes:** the message reports a run that ends on 29 Nov at 05:40. The project owner states that consent was given on **29 Nov 2026 at 18:15 IST**, after the run ended, which fits what the message says. The message and facts files are unchanged and still show 28 Nov; no copy of the original showing the 29 Nov time is in this repository.

## Labels

- **Heat logs: PLANT-REPORTED, anonymised, unaudited.**
- **Analyzer series: MEASURED (plant meter, unaudited).**

## Scale note

The plant states that its electrician entered a current scale factor of **1.5** on the Fluke on 27 Nov, so raw analyzer current, power and energy must be divided by 1.5 (about x0.6667). **This is plant-stated and unverified.** An earlier version of the analyzer notes, and the consent message, give a probe ratio of 1:1 and mention no scale factor; the file here is the later version that states it. **The raw file is untouched** (renamed only to add `_RAW`). The Studio applies the factor to a copy after loading and says so wherever scaled values appear.

## Time anomalies

Heats **H-115, H-116, H-137, H-151, H-176, H-190 and H-202** have time-order anomalies in the plant's log. Their energy values are unaffected and are included in every energy and intensity total. Time-based statistics for them are unreliable, so they are left out of duration and gap statistics only.

The later log also has gaps of about 5 to 13 hours before H-124, H-135, H-148, H-163, H-174, H-186, H-201 and H-212. These are in the log as supplied and are not removed.

## Feeder current and cables

The 780-810 A full-load feeder current quoted in the facts file and the cable notes (and the 750-810 A "operating band" in the cable notes) is a **plant-stated nameplate value, NOT measured**. The analyzer window did not capture a sustained full-load period: after the scale factor, current derived from kVA and voltage is at most about 440 A. Cable and busbar details are as **photographed** or **seen** by the plant; no photos are in this repository.

## What is here, and what is not

Every file in this folder except this README and `SHA256SUMS` is exactly as received, byte for byte (`SHA256SUMS`, checked by `studio/test_plant.js`). Not included: the plant's one-page report (it makes a feeder-current claim the data does not support), a spreadsheet copy of the logs, the cover note, the photo list and the original archive. The documents here refer to some of those.

The Studio's nine data checks only flag inconsistencies. **They do not prove that the data is genuine.** A summary computed from these files is in [`docs/plant-a-pilot-report.html`](../../docs/plant-a-pilot-report.html).
