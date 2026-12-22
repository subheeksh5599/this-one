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
