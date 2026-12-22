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

## Table of contents

- [Live status](#live-status)
- [The problem](#the-problem)
- [What it does](#what-it-does)
- [What it is not](#what-it-is-not)
- [How a check works](#how-a-check-works)

## The problem

Say a job reads "close valve 3". The worker reaches a wall with four of the same valve, and the label is missing or painted over. A photo with a circle on it helps, but nobody checks that the worker is standing in front of the same one.

This One adds that check to the Jira job, at the point where the job is about to start.

## What it does

- **Marking.** A supervisor takes a photo on the job, drags a circle around the part and can leave a note.
- **Checking.** A worker takes a photo, puts a cross on the part they are about to touch and gets an answer.
- **Blocking.** A workflow validator can hold the job until the newest check on the current mark is a match. An admin has to add it to the transition.
- **Near miss log.** A wrong part answer adds a comment to the job. Repeats within two minutes do not.
- **Dashboard.** The Part checks page lists marked jobs as wrong part, not clear, not checked or confirmed.
- **Rovo agent and MCP tools.** They read which jobs are blocked and why. They cannot mark or confirm a part.

## What it is not

It is not a safety system, and a match does not mean the equipment is safe to work on. It does not read labels, barcodes or GPS. It does not stop someone who sets out to cheat it: matching happens on the worker's device, so [the numbers can be forged](docs/LIMITS.md#forged-numbers).

## How a check works

1. The browser loads the marked photo and the worker's photo, both 1280 pixels wide.
2. OpenCV.js finds features in each and pairs the ones that agree in both directions.
3. The pairs nearest the mark decide where the circled spot went.
4. The same step runs backwards. If the spot does not land near where it began, the app refuses.
5. The browser sends the position and four evidence numbers to the server.
6. The server applies the decision rules to those numbers and records the answer. It ignores any answer the browser sends.

| Answer | When | What the worker sees |
|---|---|---|
| Match | The cross is inside the circled spot | This one |
| Wrong part | The evidence is good and the cross is outside it | Not this one, with a direction such as "up and right" |
| Can't tell | Any evidence rule fails | I can't tell from here, with advice on the next photo |

The thresholds and the reason for each refusal are in [ARCHITECTURE.md](docs/ARCHITECTURE.md#how-a-decision-is-made).
