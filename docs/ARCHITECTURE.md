# Architecture

This One is one Forge app: static screens that run in the browser, and a few functions that run on Forge. It has no server of its own, and the manifest declares no external addresses.

This page describes what the code does. Most of it has been seen working in Jira. [LIMITS.md](LIMITS.md#not-yet-proven) lists what is still unproven and what can go wrong.

## The parts

```mermaid
flowchart TB
  subgraph jira[Jira]
    direction LR
    panel[Job panel]
    page[Part checks page]
    move[Workflow transition]
    rovo[Rovo agent and MCP tools]
  end
  subgraph browser[Browser, inside the Forge iframe]
    direction LR
    ui[ui/job.js<br/>mark and photo check]
    live[ui/live.js<br/>live camera check]
    dash[ui/dashboard.js<br/>job list]
    engine[engine/locate.js<br/>OpenCV.js matching]
    lock[engine/lock.js<br/>agreeing frames]
  end
  subgraph forge[Forge functions]
    direction LR
    index[src/index.js<br/>permissions and Jira calls]
    service[src/service.js<br/>records and start gate]
    rules[engine/rules.js<br/>decision rules]
  end
  subgraph storage[Forge storage]
    direction LR
    kvs[(Key-value store<br/>marks and checks)]
    photos[(Object store<br/>photos)]
  end
  panel --> ui
  page --> dash
  ui --> live
  ui --> engine
  live --> engine
  live --> lock
  ui --> index
  dash --> index
  move --> index
  rovo --> index
  index --> service
  service --> rules
  service --> kvs
  ui -->|signed URL| photos
  dash -->|signed URL| photos
```

`engine/rules.js` contains no image code. The server uses it to decide the answer that is recorded. The live check uses the same file to guide the worker before anything is saved.

| Manifest module | What it is | Code |
|---|---|---|
| `jira:issuePanel` | "This One" panel on a job | `ui/job.js` and `ui/live.js` |
| `jira:globalPage` | "Part checks" dashboard | `ui/dashboard.js` |
| `jira:workflowValidator` | "Right part confirmed" rule | `mayStart` in `src/index.js` |
| `rovo:agent` | "This One" agent | prompt in `manifest.yml` |
| `rovo:mcp` | The same three tools for MCP clients | `manifest.yml` |
| `action` | `blocked-jobs`, `job-status` and `near-misses` | `blockedJobs`, `jobStatus` and `nearMisses` in `src/index.js` |
| `objectStore` | Photo storage | `uploadUrls` and `photos` in `src/index.js` |

## Marking a part

1. The supervisor takes or chooses a photo. The browser resizes it so the longer side is 1280 pixels.
2. They tap the part, or drag outwards from its middle for a bigger circle. They can add a note of up to 200 characters.
3. The browser asks for an upload URL. The function first checks the Edit Issues permission and a 6 MB size limit, then creates a key under that job's ID.
4. The browser uploads the photo as a JPEG straight to Forge's object store.
5. `setMark` checks the photo key, the photo size and the circle, then saves the mark with a new ID.

The new ID matters. Checks name the mark they were made against, so replacing the mark cancels every earlier confirmation.

## Checking a part

A worker can choose a photo or use the live camera. Both end in the same `addCheck` call.

### With a photo

```mermaid
sequenceDiagram
  actor W as Worker
  participant B as Browser
  participant F as Forge function
  participant S as Forge storage
  W->>B: Photo, then a cross on the part
  B->>S: Fetch the marked photo
  B->>B: Match surroundings with OpenCV.js
  B->>S: Upload the check photo
  B->>F: addCheck with mark ID, aim, position, evidence
  F->>F: Check permission, mark ID and photo key
  F->>F: Decide with engine/rules.js
  F->>S: Save the check
  F-->>B: match, wrong or unsure
  B-->>W: Answer drawn on the photo
```

### With the live camera

The worker keeps the part in the ring in the middle of the screen. Each camera frame is compared with the marked photo, and `engine/lock.js` decides when to trust the result:

- Three frames in a row must pass every rule.
- Their positions must agree within 18 pixels, once carried into the newest frame.
- The scene must have shifted by at least 12 pixels across those frames. Copies of one frame, or a phone held still, only get "Move a little".
- One unclear or disagreeing frame starts the count again.

| Result | What happens |
|---|---|
| Locked, aim inside the circle | The frame freezes. The worker selects **Confirm this part**, and only then is the check saved. |
| Locked, aim outside the circle | The screen says "Not this one" with a direction. If the worker held that aim through the three frames, one wrong check is saved for that live session. |
| Not locked | Nothing is saved. The screen shows advice. |

### What the server receives

The matching runs on the worker's device, so the function receives numbers rather than proof. It ignores any verdict in the request and decides from the numbers itself. Someone could still forge the numbers; see [Forged numbers](LIMITS.md#forged-numbers).

### Where the matching runs

`ui/match.js` first tries a background worker, so the camera picture stays smooth. Jira's content policy blocks OpenCV.js there. The app then loads the same code on the page and carries on. The picture may pause while a frame is compared.

If the worker or a comparison fails, or a live check is still looking after 12 seconds, the browser sends a line of text and numbers to the app's log. It is cut to 500 characters and never contains a photo.

## How the engine finds the spot

`engine/locate.js` never tries to recognise the part. It asks where the marked spot went between two photos.

1. Even out shadows and harsh light in small tiles of both photos (local contrast correction).
2. Find visual features with two detectors, ORB and AKAZE. Keep at most 3000 from each.
3. Pair features that choose each other in both directions.
4. Take up to 30 pairs nearest the mark, all within 190 pixels of it. With fewer than 6, this ring gives no answer.
5. Fit one affine movement to them with RANSAC. At least 6 pairs, and 30% of those used, must agree.
6. Reject movements a camera could not plausibly make: mirrored, stretched more than 3 to 1, or scaled below a quarter or above four times.
7. If fewer than 8 pairs agree, or they leave a gap wider than 220 degrees, try again with up to 90 pairs within 380 pixels.
8. Move the mark's centre with that fit. This is the position in the worker's photo.
9. Look at the pairs beyond that ring, up to 700 pixels from the mark. Count how many landed where the fit says they should. The allowance grows with distance, because the scene is not flat.
10. Carry the position back to the marked photo and measure how far it lands from where it began.
11. Compare a small close-up of the spot in both photos.

Step 9 is there for identical neighbours. Two matching doors with matching signs also have matching close surroundings. Things farther away tell them apart.

The output is a position and the six numbers the rules use:

| Number | Meaning |
|---|---|
| `votes` | Nearby pairs that agree on the movement |
| `gap` | Widest empty angle around the mark, in degrees |
| `drift` | Pixels between the start and the end of the trip there and back |
| `likeness` | How alike the two close-ups are, where 1 is identical |
| `far` | Distant pairs that support the answer |
| `share` | The part of all distant pairs that support it, from 0 to 1 |

It also reports `matches`, the total number of pairs, which no rule reads.

## How a decision is made

The limits are in `LIMITS` in `engine/rules.js`. `doubt` looks at the numbers in this order and stops at the first problem:

| Test | Reason | What the worker reads |
|---|---|---|
| A number is missing or not finite | `unreadable` | The photo could not be read. Take another one. |
| `votes` below 6 | `different-place` | This does not look like the marked place. Check the location on the job. |
| `votes` below 8 | `too-little` | Not enough of the surroundings are visible. Step back and try again. |
| `gap` above 220 degrees | `edge` | The marked part is near the edge of what I can recognise. Step back a little. |
| `drift` above 8 pixels | `unstable` | I get two different answers from here. Move closer to where the photo was taken. |
| `likeness` below 0.7 | `changed` | The spot is here, but it looks different from the marked photo. Ask whoever marked it. |
| `far` below 10, or `share` below 0.5 | `twin` | Another part here could look the same. Step back so more of the area is in the photo. |

When `gap`, `drift` or `likeness` fails and `share` is also below 0.5, the reason becomes `different-place`. A few chance matches in another room would otherwise tell the worker to step back.

The server adds one more reason, `out-of-view`. The evidence is good, but the position falls outside the photo: "The marked part is outside this photo. Step back until it is in view."

If nothing is in doubt, `judge` compares the aim with the position found. Inside the circle is a match. Outside is the wrong part, with a direction from the aim to the right one: up, down, left, right, or a pair such as "up and right". The screen turns these into words such as "to the left" or "above". Anything in doubt is "unsure", even when the aim is perfect.

## The start gate

`gate` in `src/service.js` reads the current mark and finds the newest check made against it.

| State | Can the job start? | Message |
|---|---|---|
| No mark | No | Mark the right part on this job before starting it. |
| No check on this mark | No | Check the part with your phone before starting this job. |
| Newest check is a match | Yes | |
| Newest check is wrong | No | The last check was on the wrong part. Check again before starting. |
| Newest check is unsure | No | The last check was not clear, followed by the advice above. |
| Newest check is unsure, and a project admin approved that check | Yes, but the part is not confirmed | |

The workflow validator calls `mayStart`, which looks the job up as the app and returns this result. An error in the lookup or in storage returns a refusal, so failures keep the job blocked. An admin has to add the validator to the transition that starts work.

### Approval without a match

`approve` lets a job start when the newest check is unsure. It takes one of four reasons and an optional note, and needs the Administer Projects permission. The approval names one check, so a newer check or a new mark cancels it. A check on the wrong part cannot be approved.

The comment is written first, as the admin, so Jira shows who approved. If Jira refuses the comment, nothing is approved. `gate` then returns `open: true` with `confirmed: false`, and the agent tools return `partConfirmed: false` with the reason in `approvedWithoutMatch`.

## Checking the marked photo

Before a mark is saved, `inspect` in `engine/locate.js` counts the detail around the circle and `markDoubt` in `engine/rules.js` applies the limits above to all of it. A check only ever uses part of that detail, so a photo that fails here would be refused every time. Blur gives a warning instead. This runs in the browser. If the engine cannot load, the mark is saved without it.

## Near misses

When the server's answer is "wrong part", `addCheck` saves the check and then writes a comment on the job as the app. The comment gives the direction of the right part. Each mark gets at most one comment every two minutes, counted from the last check that was flagged as a near miss. If the comment fails, the check stays saved.

## Storage

| Where | Key | Contents |
|---|---|---|
| Key-value store | `mark:<job id>` | Mark ID, photo key and size, circle, note, who, when |
| Key-value store | `checks:<job id>` | The 20 newest checks: mark ID, photo key and size, aim, position found, answer, near miss flag, who, when |
| Key-value store | `approval:<job id>` | Which check was approved, the reason, note and time |
| Object store | `<job id>/mark/<uuid>` | Marked photo |
| Object store | `<job id>/check/<uuid>` | Check photo |

Marks and checks have separate keys. If a supervisor replaces the mark while a worker is checking, the check still names the old mark and cannot open the gate.

The evidence numbers are not stored. Nothing deletes photos yet.

## Permissions

| Scope | Why |
|---|---|
| `read:jira-work` | Read jobs, and ask Jira what the current user may do |
| `write:jira-work` | Add near miss and approval comments |
| `storage:app` | Keep marks, checks and photos |
| `read:graph:issue:jira` | Ask Teamwork Graph, as the current user, which jobs are connected to this one |

The manifest also allows `unsafe-eval` for scripts, which the OpenCV.js build needs.

Installing the app does not give everyone access to everything. For each request from the panel, the function asks Jira what that user may do on that job:

| Action | Jira permission |
|---|---|
| See the mark and checks | Browse Projects |
| Mark a part | Edit Issues |
| Check a part | Transition Issues |
| Approve without a match | Administer Projects |

The dashboard, the photo links and the agent tools ask Jira for jobs as the current user, so jobs that user cannot see are left out. Two calls run as the app instead: the validator's lookup and the near miss comment.

## Rovo and MCP tools

`blocked-jobs` lists marked jobs whose status is in the To Do category and whose gate is closed. `job-status` answers for one job key. `near-misses` lists checks that pointed at the wrong part in the last 1 to 90 days, 7 by default, and says whether the right part has been confirmed since. It also returns the jobs that are blocked now. The first two return the key, summary, status, assignee, whether the part is confirmed, whether an admin approved it without a match, why it is blocked and the last check. `blocked-jobs` returns at most 50 jobs and says how many it found in total. None of them changes anything: there is no tool that marks a part or confirms one, and the agent's prompt tells it never to offer that.

External MCP clients are [off by default](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/). A site or organisation admin has to turn the tools on for the installed app. The Rovo agent has been seen answering. One outside MCP client has called all three tools.

## Build

`npm run build` bundles `ui/` into `static/app/build` with esbuild. OpenCV.js goes in a separate file that loads only when someone runs a check. The build folder is not in git, so build before you deploy.

## Benchmark

`bench/run.mjs` runs the same `engine/locate.js` in Node on photos from [ETH3D](https://www.eth3d.net). For each ordered pair of photos that share at least 40 keypoints, it carries up to 12 of them from one photo to the other and measures the distance to ETH3D's position for the same point.

| Label in the results file | Meaning |
|---|---|
| `right` | Within 20 pixels, on photos whose longer side is 1280 pixels |
| `close` | More than 20 and up to 40 pixels away |
| `wrong` | More than 40 pixels away |
| `refused` | The engine declined to answer |

The photos are not redistributed here. The README has the [current figures](../README.md#what-the-benchmark-measures), and [LIMITS.md](LIMITS.md#what-the-benchmark-does-not-show) explains what they leave out.
