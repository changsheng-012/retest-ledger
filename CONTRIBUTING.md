# Contributing

Start with Node.js 20 or newer. Open `index.html` directly for the dashboard. Run `npm test` and `npm run build` before proposing a change.

- Keep assessment rules and planner logic in `src/ledger.js` so the CLI and dashboard stay consistent.
- For a change to the fixture, edit `scripts/sample.js` and run `node scripts/sample.js` to regenerate both copies.
- Add a failing test that explains the case your change addresses. For planner work, keep the independent exhaustive comparison.
- Use only fictional records. Keep client information, credentials and private reports out of issues, screenshots and commits.
- Document changes to the versioned format and sample results. Explain how you tested the change and any remaining limitations.
