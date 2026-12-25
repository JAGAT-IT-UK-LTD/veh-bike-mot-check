# MOT open data totals

The figures in our MOT guides come from here, so anyone can run them again.

- Source: "Anonymised MOT tests and results", Department for Transport, on data.gov.uk, Open Government Licence v3.0. The newest year test by test is 2025 (files of 22 June 2026 on https://open.data.dvsa.gov.uk/mot-anonymised/index.html, Driver and Vehicle Standards Agency).
- `totals.py` reads the 2023 result file and keeps totals only: tests and first time fails by make and model, by age, by postcode area, and mileage bands by age.
- `study.py` joins every failed test of 2025 with its reasons for failing, by make, model and age.
- `drops.py` joins two years on the anonymous vehicle number and counts how often the mileage went down.
- Counted: normal tests (test type NT) that ended in a pass, a pass after rectification, or a fail. A first time fail is a fail or a pass after rectification, the way DVSA counts it.
- Runs on a free GitHub runner: push to the branch `data/mot-open-data`. Nothing here runs on the website.

`taxi.py` (commit message with `[taxi]`): cars whose MOT passes came 2 to 8 months apart at least twice in 2024 and 2025, the rhythm of a licensed taxi. By model, test area and age. Totals only. `test_taxi.py` runs first on made up cars with known answers.
