# Architecture

This One is one Forge app: static screens that run in the browser, and a few functions that run on Forge. It has no server of its own, and the manifest declares no external addresses.

The panel, the validator, the near miss comment and the agent tools have not yet been tested on a real Jira job. This page describes what the code does. [LIMITS.md](LIMITS.md) covers what can go wrong.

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
    ui[ui/job.js<br/>mark and check]
    dash[ui/dashboard.js<br/>job list]
    engine[engine/locate.js<br/>OpenCV.js matching]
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
  ui --> engine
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

`engine/rules.js` contains no image code. The function uses it to decide the answer. The browser imports it only for the photo width and the advice text, and draws whatever the function decided.

| Manifest module | What it is | Code |
|---|---|---|
| `jira:issuePanel` | "This One" panel on a job | `ui/job.js` |
| `jira:globalPage` | "Part checks" dashboard | `ui/dashboard.js` |
| `jira:workflowValidator` | "Right part confirmed" rule | `mayStart` in `src/index.js` |
| `rovo:agent` | "This One" agent | prompt in `manifest.yml` |
| `rovo:mcp` | The same two tools for MCP clients | `manifest.yml` |
| `action` | `blocked-jobs` and `job-status` | `blockedJobs` and `jobStatus` in `src/index.js` |
| `objectStore` | Photo storage | `uploadUrls` and `photos` in `src/index.js` |

## Marking a part

1. The supervisor takes or chooses a photo. The browser redraws it 1280 pixels wide.
2. They drag a circle around the part and can add a note of up to 200 characters.
3. The browser asks for an upload URL. The function first checks the Edit Issues permission and a 6 MB size limit, then creates a key under that job's ID.
4. The browser uploads the photo as a JPEG straight to Forge's object store.
5. `setMark` validates the photo key and the circle, then saves the mark with a new ID.

The new ID matters. Checks name the mark they were made against, so replacing the mark cancels every earlier confirmation.

## Checking a part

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

The matching runs on the worker's device, so the function receives numbers rather than proof. It ignores any verdict in the request and decides from the numbers itself. Someone could still forge the numbers; see [Forged numbers](LIMITS.md#forged-numbers).
