# Retest Ledger

**Did the team fix it, or did the follow-up check miss it?**

Retest Ledger is an offline review tool for vulnerability assessment teams. It checks the evidence behind each proposed closure and helps a reviewer choose which records to investigate in a limited amount of time.

**[Open the live demo](https://changsheng-012.github.io/retest-ledger/)** · [Download the project](https://github.com/changsheng-012/retest-ledger/archive/refs/heads/main.zip) · [Input format](docs/format.md) · [Planner and benchmarks](docs/engineering.md) · [Privacy](SECURITY.md)

![Retest Ledger showing the 24 fictional campus findings and a 45-minute review plan](docs/overview.jpg)

## Try it in one minute

Open the [live demo](https://changsheng-012.github.io/retest-ledger/) or extract the ZIP and open **`index.html`** in a browser. The fictional campus dataset loads immediately. No installation, account, API key or running server is required.

1. Open **RL-101 · Session expiry**. A pass on 11 December was followed by a skipped check on 20 December. The case stays unverified.
2. Drag **Review budget** from **45** to **55 minutes**. The plan grows from six gaps to all eight. The verdicts stay the same.
3. Set **14-day policy** to **30 days**. Two older passes now qualify. The preview shows the effect before you apply it.
4. Choose **Export report** for a JSON record of the decisions, reasons and proposed reviews. Use **Import JSON → Download example** to get an editable input file.

## What changes in the sample?

The scenario starts with 24 findings. Six have a repeat failure, so an absence-only rule would treat the other 18 as fixed. Retest Ledger asks for a full, current pass in the original scope.

| Outcome | Cases | What a reviewer learns |
| --- | ---: | --- |
| Verified | 10 | The supplied record meets the selected policy. |
| Evidence gap | 8 | Two records are missing, two are expired and four are skipped, partial, conflicting or from another scope. |
| Still open | 6 | A repeat failure is on record. |

This comparison uses an intentionally simple baseline and fictional data. A verified result speaks only to the supplied evidence. The decision to close a real case remains with the responsible reviewer.

## Why build this?

Existing platforms already track remediation. [DefectDojo](https://docs.defectdojo.com/asset_modelling/engagements_tests/os__findings/) documents optional closure when an earlier finding disappears from a reimport. [Qualys](https://docs.qualys.com/en/vm/latest/knowledgebase/qids_created.htm) describes a case in which lost access to supporting information can affect a fixed status.

Retest Ledger gives a small team a separate, inspectable review step. It combines three capabilities in one local workflow.

- **An explanation for each decision.** Compare dates, coverage and scope against the original finding. Inconsistent records on the same day stay visible.
- **A policy preview.** See exactly how many cases would change under a different age limit before adopting it.
- **A time budget that accounts for overlap.** When two reviews cover the same case, count its weight once. For up to 16 eligible review options, the planner finds the best combination. Larger sets use a clearly labelled estimate.

The tool consumes a [small JSON contract](docs/format.md). Teams need to map their existing exports to that contract. It does not collect evidence, connect to target systems or replace a vulnerability management platform.

## Run it from a terminal

The browser and CLI share [one decision engine](src/ledger.js). The command-line tools use Node.js 20+ and the standard library. No packages need to be installed.

```sh
node cli.js examples/campus.json --summary
node cli.js examples/campus.json --minutes 55 --days 14 > retest-report.json
node cli.js examples/campus.json --gate --summary
```

`--gate` returns exit code `2` if any case is open or lacks evidence. The sample intentionally triggers it. Invalid input returns `1`. A completed review otherwise returns `0`. Keep real inputs and reports private.

## Test and reproduce

[![Automated tests](https://github.com/changsheng-012/retest-ledger/actions/workflows/test.yml/badge.svg)](https://github.com/changsheng-012/retest-ledger/actions/workflows/test.yml)

```sh
npm test
npm run benchmark
npm run build
```

The tests include conflicting records, leap-day boundaries, malformed input, repeat failures, budget limits and 250 seeded comparisons with an independent exhaustive search. The build produces a portable, single-file demo at `dist/Retest_Ledger_Demo.html`.

A [five-run local benchmark](docs/engineering.md#reproduce-the-scale-check) measured a **660 ms median** for validation, indexing, assessment and planning with **100,000 fictional findings and 200,000 retest records**. File parsing, rendering and report serialisation are excluded.

## Project map

| Path | Purpose |
| --- | --- |
| [`src/ledger.js`](src/ledger.js) | Input validation, review policy and weighted coverage planner |
| [`src/app.js`](src/app.js) | Evidence flow, record history, filters, imports and exports |
| [`examples/campus.json`](examples/campus.json) | Editable fictional dataset |
| [`scripts/`](scripts) | Repeatable sample generation, scale check and portable build |
| [`tests/`](tests) | Policy, CLI and planning regression tests |

Built around the retest and reporting stages of ethical hacking and vulnerability assessment. Please use synthetic examples when reporting issues. See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md).
