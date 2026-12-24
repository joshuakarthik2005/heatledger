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

and requires that the plant's name, personal names, contact details and identifying images are not published. No images are published.

On 24 Dec 2026 the plant confirmed in writing that the anonymised files may be published, provided no plant names, personal names, contact details or identifiable photos appear.

The consent message is dated **29 Nov 2026** (`01_Plant_Reply_WhatsApp.txt`, headed 11:42 IST), after the run it describes ended.

**Note on the date.** The first copies of the message and of the facts file supplied to this project were dated 28 Nov 2026. The project owner states that this was the plant's mistake and that the plant then sent the copies here, dated 29 Nov. Each differs from the first copy by that one character. Neither was checked independently against the original message.

**Second heat log.** The later log runs to 7 Dec, after that message. The plant's written OK of 24 Dec 2026 covers all anonymised files in this folder. The message itself is not published.

**An earlier, separate log.** In October 2024 the same foundry supplied a shorter shift log. It is not part of this data set and is never pooled with the 128 heats here.

## Labels

- **Heat logs: plant-supplied, not independently audited.**
- **Analyzer series: plant-supplied analyzer export (not independently audited).**

## Scale factor

The plant states that raw analyzer current, power and energy must be divided by 1.5: **x0.6667 per the plant's note, not independently checked**. The "1:1" in the consent message is the probe ratio; the plant states that the 1.5 is a separate analyzer setting. **The raw file is untouched** (renamed only to add `_RAW`). The Studio applies the factor to a copy after loading and says so wherever scaled values appear.

## Agreement between the two datasets

After the plant-stated x0.6667 factor, the analyzer energy inside the 29 logged heat windows is 9,463 kWh, equal to the panel total of 9,463 kWh to within 1 kWh. The 28 full heats differ individually by -2% to +5% and sum to +86 kWh. Heat H-2411-115 reads 127 kWh on the analyzer and 213 kWh on the panel over its logged window (04:55-05:35), which the analyzer fully covers (the analyzer file runs to 05:40). The plant's log remark attributes the short heat to a power cut for analyzer removal at 05:40. The logged tap time is 05:35 and the analyzer file runs to 05:40. The analyzer reads 127 kWh and the panel 213 kWh for the logged window. The plant states the tap was at 05:35, the main isolator was cut at 05:40 for removal of the analyzer, and the 213 kWh is the panel reading at tap; it states the analyzer captured only the portion up to power-down. The analyzer file, however, runs to 05:40 and fully covers the logged window 04:55-05:35. At the analyzer's observed peak of 296 kW, a 40-minute window can hold at most about 197 kWh, below the panel's 213 kWh. This is not reconciled. The analyzer total including the minutes between heats is 9,665 kWh. The agreement is closer than independent instruments would normally give, so the two datasets are not treated as independent corroboration of each other.

## Known limitations

- **Plant-stated:** the 1.5 scale factor and the x0.6667 correction are plant-stated, not independently checked. The raw file is published unchanged.
- **Plant-stated:** the panel kWh readings are taken manually by the furnace operator at tap and charge times, and the panel meter does not count energy between heats. The panel log therefore gives no idle-energy figure. Each heat's "before" reading equals the previous heat's "after" reading exactly, across all 128 heats.
- **Plant-stated:** the furnace was off overnight in the 29 Nov-6 Dec log (that is the file name; the log runs to 7 Dec). It has eight overnight gaps of 5-13 hours, while the 27-29 Nov log runs through the night.
- Seven heats have time-order anomalies (H-2411-115, 116, 137, 151, 176, 190, 202). Their energy is included, their timings are excluded from time statistics.
- **Plant-stated:** the plant's specification sheet lists a full-load feeder current of 780-810 A, matching the 550 kW nameplate. The analyzer export, after the scale factor, peaks at about 296 kW (derived current about 420-440 A, as the file has no current column) with an average melt power of about 240 kW. The plant states the furnace ran at about 54% of rated power (the figure at that peak) because of a supply limit. All plant-stated, not independently checked.
- **Plant-stated:** the analyzer CSV is the direct export from the Fluke software, with no manual edits, trimming or Excel re-saves, and a backup copy on the plant's server is identical. The instrument's native file has not been provided. Not independently checked.
- The analyzer covers 29 of the 128 heats. The other 99 rest on the plant's log alone.
- Nothing here is audited, certified or independently verified.

## What is here, and what is not

Every file in this folder except this README and `SHA256SUMS` is exactly as supplied, byte for byte (`SHA256SUMS`, checked by `studio/test_plant.js`). Not included: the plant's one-page report, a spreadsheet copy of the logs, the cover note, other index files and the original archive. The documents here refer to some of those.

The Studio's nine data checks only flag inconsistencies. **They do not prove that the data is genuine.** A summary computed from these files is in [`docs/plant-a-pilot-report.html`](../../docs/plant-a-pilot-report.html).
