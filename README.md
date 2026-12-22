<div align="center">

# THIS ONE

### Shows a worker the exact part they are meant to touch before a Jira job can start.

![Tests](https://img.shields.io/badge/tests-62%20passing-2ecc71)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)
![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC)
![OpenCV.js](https://img.shields.io/badge/OpenCV.js-in%20the%20browser-5C3EE8)
![Mobile and desktop](https://img.shields.io/badge/works%20on-mobile%20and%20desktop-0ea5e9)
![Stage](https://img.shields.io/badge/stage-early%20release-f59e0b)

[![Demo video](https://img.shields.io/badge/demo%20video-2%20min%2044%20s-FF0000)](https://youtu.be/jWpVWSlN7c0)
[![Try it in your browser](https://img.shields.io/badge/try%20it-in%20your%20browser-ffc400)](https://this-one-indol.vercel.app/#try)
[![Judge guide](https://img.shields.io/badge/judge%20guide-step%20by%20step-24292f)](docs/JUDGES.md)
[![Architecture](https://img.shields.io/badge/architecture-how%20it%20decides-24292f)](docs/ARCHITECTURE.md)
[![Limits](https://img.shields.io/badge/limits-where%20it%20fails-24292f)](docs/LIMITS.md)

**[Demo](#demo)** · **[Live status](#live-status)** · **[How a check works](#how-a-check-works)** · **[Run it yourself](#run-it-yourself)** · **[Benchmark](#what-the-benchmark-measures)**

</div>

This One is an Atlassian Forge app for Jira. A supervisor photographs the equipment and circles the part on the job. Before starting, the worker points a phone at the part they are about to touch, or chooses a photo. The app answers in one of three ways: this one, not this one (with a direction), or I can't tell from here.

Two identical valves look identical, so the app does not try to recognise the valve. It matches what is around it.

**Works on mobile and desktop.** Open the Jira job in your phone's browser and use the live camera, or choose a photo on a computer. On a phone in Jira, we have opened the camera, saved a mark and had the live check recognise the marked part. Catching the wrong part has been seen in Jira with photos on a computer, not yet with the live phone camera.

```
same-looking part   ≠  same part
too little evidence →  "I can't tell from here"
newest check on the current mark is a match  →  the job may start
```

## Demo

[![Watch the demo: two identical valves, one circled as This one, the other crossed out as Not this one](docs/assets/demo.jpg)](https://youtu.be/jWpVWSlN7c0)

[Watch the demo on YouTube](https://youtu.be/jWpVWSlN7c0) (2 min 44 s). The Jira screens are timed captures of the production app. The valve photos are the built-in computer-made samples.

**[Try the matcher in your browser](https://this-one-indol.vercel.app/#try)**, with no Jira and no sign-in. It runs the same matching code on the sample photos.

## Live status

The app is deployed to production and installed on one Jira site. The main path has been seen working in that production version, in an ordinary Jira software project: the job is blocked before a check, stays blocked after a wrong one, and starts once the right part is confirmed. Catching the wrong part with a **live phone camera** in Jira has not been seen yet.

| Part | Status | Evidence |
|---|---|---|
| Decision rules, live lock, start gate and dashboard sorting | Tested with a fake store and made-up numbers | `npm test`, 62 tests |
| Photo matching | Measured on three public photo sets | [`bench/results/latest.json`](bench/results/latest.json) |
| Setup up to `npm run build` | Run from a fresh clone | [Run it yourself](#run-it-yourself) |
| Panel opens inside a Jira job | Seen working | Checked by hand |
| Camera opens on a phone in Jira | Seen working | Checked by hand |
| A mark saves on a phone in Jira | Seen working | Checked by hand |
| Live check recognises the marked part on a phone in Jira | Seen working | Checked by hand, one phone |
| Live check catches the wrong part on a phone in Jira | Not yet proven | Works in a desktop browser test |
| Start gate on a real transition | Seen working | Checked by hand on the production version, 22 December 2026: blocked, still blocked after a wrong check, then allowed |
| Near miss comment on a real job | Seen working | Checked by hand on the production version, 22 December 2026 |
| Approval without a match | Form opens in Jira, not yet submitted there | Works in a desktop browser test |
| Photo check before marking | Not yet seen in Jira. Sample photos skip it | Works in a desktop browser test |
| Dashboard inside Jira | Seen working | Checked by hand on the production version, 22 December 2026 |
| Sample photos inside Jira | Seen working | Checked by hand on the production version, 22 December 2026: wrong part, right part and another room |
| Warning from a nearby job, using Teamwork Graph | Seen working | Checked by hand on the production version, 22 December 2026. The graph found the other job in the space. For linked jobs, the link comes from Jira, because the graph listed none |
| Rovo agent reports near misses and blocked jobs | Seen working | Checked by hand on the production version, 22 December 2026 |
| Rovo agent declines to confirm a part | Seen working | Checked by hand on the production version, 22 December 2026 |
| Answers through an outside MCP client | Seen working | Checked by hand on the production version, 22 December 2026: all three tools called from one client |

## Table of contents

- [Demo](#demo)
- [Live status](#live-status)
- [The problem](#the-problem)
- [Who it can help](#who-it-can-help)
- [What it does](#what-it-does)
- [What it is not](#what-it-is-not)
- [How a check works](#how-a-check-works)
- [Architecture](#architecture)
- [Where each rule is enforced](#where-each-rule-is-enforced)
- [What the benchmark measures](#what-the-benchmark-measures)
- [Limitations](#limitations)
- [Security](#security)
- [Run it yourself](#run-it-yourself)
- [Project layout](#project-layout)
- [Tech stack](#tech-stack)
- [Documentation](#documentation)
- [License](#license)

## The problem

Say a job reads "close valve 3". The worker reaches a wall with four of the same valve, and the label is missing or painted over. A photo with a circle on it helps, but nobody checks that the worker is standing in front of the same one.

This kind of mistake is real. On 1 February 2025, contractors at a refinery in Martinez, California opened the wrong flange, and it led to a fire. The refinery's [own investigation](https://www.cccfpd.gov/DocumentCenter/View/965/MRCs-Internal-Root-Cause-Investigation-June-2025-PDF) is public.

This One adds that check to the Jira job, at the point where the job is about to start.

## Who it can help

The refinery is one example. The same mistake can happen wherever many parts look alike and the work starts from a Jira job:

| Field | The part to get right |
|---|---|
| Electrical | Breaker, panel or cable |
| Data centres | Server, port or power cable |
| Factories | Motor, pump or sensor on a line of identical machines |
| Buildings | Valve, air conditioning unit or fire damper |
| Water and energy | Pump, meter or valve |
| Telecom | Cabinet, antenna or fibre connection |

The app is not tied to one type of equipment, because it matches what is around the part. These are places it could help, not places it has been used: it has been tested on indoor scenes, and no team in these fields has tried it yet. Rows of identical breakers or server racks may be harder, because their surroundings look alike too, so expect more refusals there.

## What it does

- **Marking.** A supervisor takes or chooses a photo on the job, taps the part or drags a circle around it, and can leave a note. The app refuses a photo that no check could ever pass, such as a part at the very edge, and warns about a blurred one.
- **Live check.** A worker keeps the part in the ring on the camera screen. The app answers only after three frames in a row agree and the camera has moved between them. The worker then confirms the match.
- **Photo check.** Without a camera, the worker chooses a photo and puts a cross on the part they are about to touch.
- **Blocking.** A workflow validator can hold the job until the newest check on the current mark is a match. An admin has to add it to the transition.
- **Approval without a match.** If dirt, light or access keeps the app from telling, a project admin can let the job start with a reason. Jira records it as a comment from that admin. The part is never shown as confirmed, a check on the wrong part cannot be approved, and the next check cancels the approval.
- **Near miss log.** A saved check on the wrong part adds a comment to the job, at most one every two minutes for each mark.
- **Dashboard.** The Part checks page lists marked jobs as wrong part, not clear, not checked, approved, confirmed or finished. It counts near misses, tags jobs that use sample photos and saves a check log as a CSV file.
- **Rovo agent and MCP tools.** They read which jobs are blocked and why. They cannot mark or confirm a part.

## What it is not

It is not a safety system, and a match does not mean the equipment is safe to work on. It does not read labels, barcodes or GPS. It does not stop someone who sets out to cheat it: matching happens on the worker's device, so [the numbers can be forged](docs/LIMITS.md#forged-numbers).

## How a check works

1. The browser resizes the marked photo and the worker's photo so the longer side is 1280 pixels.
2. OpenCV.js evens out shadows and harsh light, finds features in each photo and pairs the ones that choose each other.
3. The pairs nearest the mark decide where the circled spot went. If the close surroundings are too plain, the search widens from 190 to 380 pixels.
4. Pairs farther away must support that answer. This is what separates the right part from an identical one beside it.
5. The first step runs backwards too. If the spot does not land near where it began, the app refuses.
6. The browser sends the position and the evidence numbers to the server.
7. The server applies the decision rules to those numbers and records the answer. It ignores any answer the browser sends.

The live check repeats steps 1 to 5 on camera frames and saves only when there is something to record: a match the worker confirms, or one steady aim at the wrong part.

| Answer | When | What the worker sees |
|---|---|---|
| Match | The evidence is good and the aim is inside the circled spot | This one |
| Wrong part | The evidence is good and the aim is outside it | Not this one, with a direction such as "to the left" |
| Can't tell | Any evidence rule fails | I can't tell from here, with advice on the next photo |

The limits and the reason for each refusal are in [ARCHITECTURE.md](docs/ARCHITECTURE.md#how-a-decision-is-made).

## Architecture

```mermaid
flowchart LR
  photo[Marked photo and<br/>worker's photo] --> match[Browser<br/>OpenCV.js matching]
  match -->|position and evidence| rules[Forge function<br/>decision rules]
  rules --> store[(Forge storage)]
  store --> gate[Workflow validator]
  store --> board[Dashboard]
  store --> agent[Rovo and MCP tools]
```

Photos go to Forge object storage. Marks and checks go to Forge's key-value store. The manifest declares no outside servers. Matching is meant to run in a background worker. Jira's content policy blocks that, so inside Jira it runs on the page instead. [ARCHITECTURE.md](docs/ARCHITECTURE.md) covers storage, permissions and the full data flow.

## Where each rule is enforced

| Rule | Code | Test |
|---|---|---|
| Weak evidence is never a match | `engine/rules.js` | `weak evidence is never a match, even when aimed perfectly` |
| An identical neighbour is refused | `engine/rules.js` | `too few distant matches is refused even when all of them agree` |
| A live answer needs agreeing frames | `engine/lock.js` | `three agreeing frames from a moving camera lock` |
| A still camera never locks | `engine/lock.js` | `copies of one frame never lock, they ask the worker to move` |
| A verdict sent by the browser is ignored | `src/service.js` | `a verdict sent by the client is ignored` |
| A job stays blocked until a match | `src/service.js` | `a job stays blocked until the right part is confirmed` |
| The newest check decides | `src/service.js` | `a later wrong check locks the job again` |
| A new mark cancels old confirmations | `src/service.js` | `changing the mark cancels the confirmation` |
| Photos must belong to the job | `src/service.js` | `photos from another job and impossible positions are refused` |
| Repeated wrong aims are one near miss | `src/service.js` | `repeated wrong aims count as one near miss until two minutes pass` |
| Jira permissions are checked on each job action | `src/index.js` | No automated test |
| Errors keep the job blocked | `mayStart` in `src/index.js` | No automated test |

## What the benchmark measures

`bench/run.mjs` carries points from one real photo to another and measures how far each lands from its reference position. It uses the `pipes`, `office` and `electro` scenes from [ETH3D](https://www.eth3d.net). Those photos are not redistributed here.

Every figure below comes from [`bench/results/latest.json`](bench/results/latest.json), measured 22 December 2026.

| Result | `pipes` | `office` | `electro` |
|---|---|---|---|
| Photos | 14 | 26 | 45 |
| Trials | 1224 | 2640 | 7152 |
| Refused | 1071 | 1820 | 5617 |
| Answered, within 20 pixels | 152 | 807 | 1508 |
| Answered, 20 to 40 pixels away | 1 | 12 | 8 |
| Answered, more than 40 pixels away | 0 | 1 | 19 |
| Median error when it answered | 1.65 pixels | 1.09 pixels | 1.04 pixels |

It refuses most trials: 87% on `pipes`, 69% on `office` and 79% on `electro`. Many of those pairs were taken from very different angles. When it did answer on `office`, 807 of 820 positions were within 20 pixels, on photos whose longer side is 1280 pixels. `electro` was worse: 19 of its 1535 answers (1.2%) were more than 40 pixels off.

`pipes` and `electro` were used to choose the limits, so their results are optimistic. `office` was not used to choose any limit. The engine's search and feature settings did change shortly before this run, without looking at `office`.

The reference positions are points that ETH3D matched across the photos with COLMAP. They were not surveyed, and ETH3D [does not call them ground truth](https://www.eth3d.net/documentation). They also sit on textured spots, which are easier to match than a plain handle.

This measures where the engine places a spot in single photos. It does not measure the live check, a phone camera or a person at work. [LIMITS.md](docs/LIMITS.md#what-the-benchmark-does-not-show) has the rest.

## Limitations

- It refuses most photo pairs taken from very different angles. Stand close to where the marked photo was taken.
- Two places can still be confused if everything around them matches too, near and far.
- In Jira the matching shares the page with the camera picture, so the picture may pause during a check. Speed on a phone in Jira has not been timed.
- An old photo is accepted. Nothing proves a photo was taken on site.
- The start gate works only on transitions where an admin has added the validator.
- Photos are never deleted by the app.

The full list is in [LIMITS.md](docs/LIMITS.md).

## Security

- The job and the account come from Forge, never from the request.
- Each panel action checks the user's own Jira permission on that job.
- The dashboard and agent tools leave out jobs the user cannot see.
- The app asks for `read:jira-work`, `write:jira-work` (for the near miss and approval comments), `storage:app` and `read:graph:issue:jira` (to find connected jobs in Teamwork Graph). The last one needs an organisation admin's approval.
- When matching fails or a live check stays stuck, the browser sends a short text with numbers to the app's log. It never sends a photo there.
- The server cannot verify the evidence numbers. [What the server can trust](docs/LIMITS.md#what-the-server-can-trust) goes through each field.

## Run it yourself

```bash
git clone https://github.com/subheeksh5599/this-one.git
cd this-one
npm ci
npm test
npm run build
```

These commands, from `npm ci` on, were run in a fresh local clone on 22 December 2026 with Node v26.12.1 and npm 11.20.0. The test run ended with:

```
ℹ tests 62
ℹ pass 62
ℹ fail 0
```

To put it on your own Jira site, use a Node.js version the [Forge CLI supports](https://developer.atlassian.com/platform/forge/getting-started/), then:

```bash
npm install -g @forge/cli
forge login
forge register
forge deploy
forge install
```

`forge register` replaces `app.id` in `manifest.yml` with your own. Run `npm run build` before every deploy, because the built screens are not in git. The Forge commands were not rerun for this README. The [judge guide](docs/JUDGES.md) carries on from here, including how to add the start gate.

### Commands

| Command | What it does |
|---|---|
| `npm test` | Runs the rule, live lock, start gate and dashboard sorting tests |
| `npm run build` | Bundles the screens into `static/app/build` |
| `node samples/verify.mjs` | Runs the engine on the sample photos and fails on a wrong answer |
| `npm run bench -- <folder> pipes office electro` | Runs the benchmark and overwrites `bench/results/latest.json` |

The benchmark needs the undistorted DSLR images for each scene, [downloaded from ETH3D](https://www.eth3d.net/datasets) and unpacked into `<folder>/pipes`, `<folder>/office` and `<folder>/electro`.

## Project layout

```
this-one/
├── manifest.yml        Forge modules, permissions and the agent prompt
├── src/
│   ├── forge.js        Loads the Forge packages
│   ├── index.js        Permissions, Jira calls, validator and agent tools
│   └── service.js      What gets recorded, and when a job may start
├── engine/
│   ├── locate.js       Finds the marked spot in a second photo
│   ├── lock.js         Waits for live frames that agree
│   └── rules.js        Decision rules, limits and advice text
├── ui/                 Job panel, live check and dashboard
├── samples/            Computer-made photos to try it with
├── bench/              Benchmark and its results file
├── test/               Rule, live lock, start gate and dashboard tests
├── scripts/build-ui.mjs
├── site/               Landing page source
└── docs/               Judge guide, architecture and limits
```

## Tech stack

| Tool | Used for |
|---|---|
| Atlassian Forge | Hosting, storage, Jira modules, Rovo agent and MCP tools |
| OpenCV.js (`@techstark/opencv-js`) | Matching photos in the browser |
| Plain JavaScript | Screens and functions, with no UI framework |
| esbuild | Bundling the screens |
| Node's test runner | Tests |
| sharp | Reading photos in the benchmark and the sample check |

## Documentation

| Document | What is in it |
|---|---|
| [Judge guide](docs/JUDGES.md) | Install it, then see a wrong check, a right check and a started job |
| [Architecture](docs/ARCHITECTURE.md) | Data flow, storage, permissions and how a decision is made |
| [Limits](docs/LIMITS.md) | Where it fails and what the server can trust |
| [Sample photos](samples/README.md) | What each sample shows and how it was made |

## License

[MIT](LICENSE), subheeksh5599. OpenCV.js comes from `@techstark/opencv-js` under Apache-2.0. ETH3D photos belong to their authors and are not in this repository.
