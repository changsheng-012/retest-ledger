# How the review planner works

A reviewer can spend 45 minutes looking at several records. A single hand-off may cover three findings. A second hand-off may cover two of those same findings. Summing the two lists would overstate what the team can review.

## Objective

For each proposed review, take only its evidence gaps. Select reviews whose combined time fits the budget and maximise the weight of the **union** of those gaps. Each finding is counted once. Equal scores favour the lower cost. The exact planner orders reviews by ID and uses the smallest selection mask to settle any remaining tie.

In the sample, taking the best immediate weight per minute starts with A. It then takes B for 23 points in 45 minutes. The exact planner takes D and E for 24 points in the same time. Both options cover six gaps. The difference is which gaps the reviewer gets to examine. Review weights are supplied judgements, so the extra point is a property of this example.

## Algorithm

1. Index findings and follow-up records by stable ID. A single pass finds each latest day. A second pass checks all ties on that day.
2. Exclude reviews that are too expensive or have no current gaps. For up to 16 remaining reviews, represent each gap by a bit mask of all reviews that can cover it.
3. Aggregate the weights for each mask. Use a subset sum transform to compute the total missed weight for every possible set of excluded reviews. A gap is missed exactly when **all** its covering reviews are excluded.
4. Enumerate the affordable selections. Minimise missed weight, then minutes. Gaps without a covering review are a constant and stay visible outside the plan.
5. Above 16 eligible reviews, repeatedly select the greatest additional weight per minute and compare the result against the best single affordable review. The interface labels this as an estimate. It makes no optimality claim in this mode.

If `n` is the number of findings, `r` records, `e` review links and `k` eligible reviews, the expected indexing and assessment cost is `O(n + r + e)` using maps and sets. Exact planning adds `O(k × 2^k)` time and `O(2^k)` numerical storage. Estimated planning scans the remaining links for each pick, up to `O(k × e)` after sorting. The browser separately sorts rows, renders eight at a time and retains the dataset in memory.

## Reproduce the scale check

```sh
node scripts/benchmark.js 100000
```

The [recorded run](benchmark.json) used Node.js 24.24.0 on Linux x64. With 100,000 synthetic findings, 200,000 follow-up records, 200,000 review links and 16 review options, the five measured runs took 904, 660, 710, 589 and 602 ms. The median was **660 ms**. Process peak resident memory was about 387 MiB, including fixture construction.

Timing includes validation, indexing, the full assessment and the exact plan. It excludes data generation, JSON input and output, sorting the browser table and painting the UI. The benchmark checks the output counts and time constraint after each run. Try smaller values on memory-constrained machines. Throughput on a production workload remains unmeasured.

## Limits and failure modes

- Retest Ledger trusts the exporter to supply accurate dates, stable IDs, scope keys and review weights. It cannot authenticate a record or identify a control omitted from the original baseline.
- Day-level timestamps cannot order conflicting results within one day. They stay unresolved until a reviewer reconciles them.
- There is no shared write store, automatic integration or live acquisition. For independent teams, process separate files with the CLI. Keep overlapping reviews in the same planning run or the budget calculation loses its global meaning.
- The browser reads the entire file into memory. For larger pipelines, store the latest-day records and their disagreements by case ID in a database, then run one planner per independent budget. Benchmark that implementation separately before making scale claims.
