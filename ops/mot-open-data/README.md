# MOT open data totals

The figures in our MOT guides come from here, so anyone can run them again.

- Source: "Anonymised MOT tests and results", Department for Transport, on data.gov.uk, Open Government Licence v3.0. 2023 is the newest year published test by test.
- `totals.py` reads the 2023 result file and keeps totals only: tests and first time fails by make and model, by age, by postcode area, and mileage bands by age.
- `drops.py` joins 2022 and 2023 on the anonymous vehicle number and counts how often the mileage went down.
- Counted: normal tests (test type NT) that ended in a pass, a pass after rectification, or a fail. A first time fail is a fail or a pass after rectification, the way DVSA counts it.
- Runs on a free GitHub runner: push to the branch `data/mot-open-data`. Nothing here runs on the website.
