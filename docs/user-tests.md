# User tests (21-24 Dec 2026)

Six usability sessions with known contacts, 3 in person and 3 remote, each with verbal consent. Names are withheld. This page lists what was asked and what was found. It holds no names, no per-person rows and no quotes.

## Who took part

One person from the foundry that supplied the plant data (foundry staff, 14 years), one foundry shift operator from another plant (4 years), one energy or sustainability consultant (6 years), one procurement contact (9 years), one engineer (11 years), one student (1 year).

## Tasks

Each task was marked done unaided (yes, partly or no) and timed with a stopwatch.

1. Open the Receipts tab and say what one receipt tells you.
2. Check the receipt for heat 3 on the verifier page.
3. Edit a number in the chain and say what happens.
4. Press "Load Plant A data". Say what the label says about the numbers, and what the one data-check warning means.
5. In the break-even tab, say whether scheduling or receipts alone is right.
6. Find the product-footprint export and say what a buyer would use it for.

## Usability scale (SUS)

Each of the ten statements was scored from 1 (strongly disagree) to 5 (strongly agree):

1. I think that I would like to use this system frequently.
2. I found the system unnecessarily complex.
3. I thought the system was easy to use.
4. I think that I would need the support of a technical person to be able to use this system.
5. I found the various functions in this system were well integrated.
6. I thought there was too much inconsistency in this system.
7. I would imagine that most people would learn to use this system very quickly.
8. I found the system very cumbersome to use.
9. I felt very confident using the system.
10. I needed to learn a lot of things before I could get going with this system.

Scoring: for odd-numbered statements subtract 1 from the score; for even-numbered statements subtract the score from 5. Add the ten results and multiply by 2.5, which gives 0 to 100 for one person.

## Open questions

What would stop you using this; which receipt number a buyer would ask for; what is missing or confusing; whether you would share a heat log; whether you would trust a receipt like this from a supplier; whether you noticed the plant-data label and what it made you think.

## Results

- Done unaided: tasks 1, 2, 3 and 6, 6 of 6; task 4, 5 of 6 (one "partly"); task 5, 4 of 6 (two "partly").
- Times were stopwatch estimates, roughly 20 to 75 seconds per task.
- SUS: median 80, mean 80.0, range 60 to 95 (n = 6).
- All six noticed the plant-data label.
- No one gave an unconditional yes to trusting a receipt. Each answer depended on meter verification, a supervisor sign-off or an audit.
- The break-even wording and labels were too technical.
- The difference between a tamper-evident chain and a meter audit was unclear to one tester.
- 5 of 6 would share a heat log.
- Requested and not built: native analyzer file import, a buyer verification PDF and JSON export, an operator mobile view, multi-heat comparison export.

## Changes made after testing

1. Break-even tab: a plain one-sentence result above each chart, chosen from the result already computed, and plainer chart labels (for example "Holding power 50 kW" in place of "hold 50 kW").
2. The Plant A data line is larger and higher contrast on every view that carries it. Its text is "Plant-supplied data. Not independently audited. See data/plant-a/README.md for known limitations."
3. Next to the receipt chain and on the verifier page: "The chain proves the record was not edited after it was made. It does not prove the meter reading was correct."
4. Under the per-heat reconciliation warning, a plain line filled from the data, for example "1 of 29 heats: analyzer and panel kWh differ by more than 12%."

The plant-data labels were also reworded in the same commit, so that they say "not independently audited" or "not independently checked". These changes have not been tested again with users.

## Limitations

- Six people, all known contacts. One of them works at the foundry that supplied the data and has a stake in the result.
- One person per role, so no group result is meaningful.
- Times are stopwatch estimates, not logged.
- SUS from six people is not a benchmark.
- The sessions test usability. They do not test accuracy of the numbers or any energy saving.
- Original session notes and consent records are kept privately and available on request.
