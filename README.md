<div align="center">

# THIS ONE

### Shows a worker the exact part they are meant to touch before a Jira job can start.

![Tests](https://img.shields.io/badge/tests-15%20passing-2ecc71)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)
![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC)
![OpenCV.js](https://img.shields.io/badge/OpenCV.js-in%20the%20browser-5C3EE8)
![Stage](https://img.shields.io/badge/stage-development-f59e0b)

[![Judge guide](https://img.shields.io/badge/judge%20guide-step%20by%20step-24292f)](docs/JUDGES.md)
[![Architecture](https://img.shields.io/badge/architecture-how%20it%20decides-24292f)](docs/ARCHITECTURE.md)
[![Limits](https://img.shields.io/badge/limits-where%20it%20fails-24292f)](docs/LIMITS.md)

**[Live status](#live-status)** · **[How a check works](#how-a-check-works)** · **[Run it yourself](#run-it-yourself)** · **[Benchmark](#what-the-benchmark-measures)**

</div>

This One is an Atlassian Forge app for Jira. A supervisor photographs the equipment and circles the part on the job. Before starting, the worker photographs the part they are about to touch. The app answers in one of three ways: this one, not this one (with a direction), or I can't tell from here.

Two identical valves look identical, so the app does not try to recognise the valve. It matches what is around it.

```
same-looking part   ≠  same part
too little evidence →  "I can't tell from here"
newest check on the current mark is a match  →  the job may start
```

## Live status

The app is deployed to a Forge development environment and installed on one demo site. Several parts have not been tried on a real job yet.

| Part | Status | Evidence |
|---|---|---|
| Decision rules and start gate logic | Tested with a fake store | `npm test`, 15 tests |
| Photo matching | Measured on one public photo set | [`bench/results/latest.json`](bench/results/latest.json) |
| Setup up to `npm run build` | Run from a fresh clone | [Run it yourself](#run-it-yourself) |
| Panel opened inside a Jira job | Not yet tested | None |
| Validator on a real transition | Not yet tested | None |
| Near miss comment on a real job | Not yet tested | None |
| Rovo agent and MCP tools | Not yet tested | None |
| Real phone camera | Not yet tested | None |
