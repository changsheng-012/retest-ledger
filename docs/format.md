# Bring an assessment

Export an anonymised, authorised baseline and the associated follow-up records to one UTF-8 JSON file. Keep original reports in your team's evidence store. This tool only needs a small projection.

A minimal input with one missing retest and one proposed review follows. Save it as `local/review.json` and open **Import JSON**.

```json
{
  "version": 1,
  "name": "Example review",
  "asOf": "2026-12-20",
  "findings": [
    {
      "id": "R-1",
      "service": "Student portal",
      "control": "Session expiry",
      "opened": "2026-11-18",
      "scope": "portal.session.v2",
      "weight": 4
    }
  ],
  "records": [],
  "reviews": [
    {
      "id": "A",
      "title": "Collect the owner review",
      "minutes": 15,
      "covers": ["R-1"]
    }
  ]
}
```

To see how a complete pass changes the result, replace the empty `records` array in this fictional example with the following array.

```json
[
  { "id": "R-1", "date": "2026-12-19", "scope": "portal.session.v2", "outcome": "pass", "coverage": "full" }
]
```

## Data contract

| Field | Rules |
| --- | --- |
| `version`, `name`, `asOf` | Version 1, a display name and the review date. All dates use `YYYY-MM-DD` in UTC. |
| `findings` | One row per original finding. A stable, unique ID identifies a particular service and control. Set `opened` before the review date. |
| `scope` | An opaque comparison key for the control revision, review context and assessed component. Use the same key only when all three are comparable. A rename alone does not establish equivalence. |
| `weight` | A whole number from 1 to 5 set by the reviewer. Higher values mean greater review importance. This is a planning input, independent of the verification decision. |
| `records` | Each row references an existing finding ID. The date must be strictly after `opened` and no later than `asOf`. Multiple records are allowed. |
| `outcome`, `coverage` | Choose `pass`, `fail` or `skip` and `full` or `partial`. For a skip, coverage describes what was intended. A skip never supplies a pass. |
| `reviews` | Proposed desk reviews. Use unique IDs, titles, whole minutes from 1 to 480, and a non-empty list of distinct finding IDs in `covers`. An empty reviews array is valid. |
| Labels and IDs | Trimmed labels have 1–96 characters. IDs and scope keys have 1–48 ASCII letters, numbers, dots, underscores or hyphens, beginning with a letter or number. Matching is case-sensitive. |

All keys shown above are required. The importer rejects unexpected fields. Input limits are 64 MiB, 100,000 findings, 300,000 records, 128 reviews and 500,000 total references across review lists. Smaller devices can run out of memory well before these limits.

## Decision order

1. Group records by ID. With none, flag **Missing retest**.
2. Use all records on the latest day. Disagreement in outcome, scope or coverage means **Conflicting records**. File order is irrelevant.
3. Require the original scope. A different scope leaves an evidence gap, including a failure outside the original scope.
4. An in-scope failure stays **Still open**, even if old or partial. A skipped check leaves a gap.
5. A partial or expired pass also leaves a gap. A full pass up to and including the age limit earns **Verified**.

A later skip can therefore supersede an earlier pass. The default age limit is 14 days. The browser lets you preview a change from 1 to 365 days. The review date in the file anchors all calculations so the result is reproducible.

## Report contract

The download is a decision report. Keep the original file if you want to import it again. The report includes the review name, as-of date, policy, five counts, per-finding decisions and the plan. Each row has a reason, a proposed next step and a latest-day failure flag. The report omits the original record history.

The comparison counts every finding with no latest-day failure as a hypothetical closure. The unsupported count is the subset lacking a verified pass. A conflicting day that contains a failure leaves a gap while also being excluded from hypothetical closures. The two gap counts can therefore differ.

Only reviewed evidence can support a change of state. Building a plan never edits any record or closes a finding.
