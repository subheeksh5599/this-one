---
name: this-one
description: Use when someone asks which Jira jobs are blocked by a part check, whether the right part was confirmed on a job, or where a worker pointed at the wrong part. Read only.
---

# This One

This One keeps a Jira job from starting until a worker has shown, with a photo, that they are at the part the supervisor marked. These tools read that record. None of them can change it.

## The rule that matters most

Never say a part is right, safe or confirmed unless `partConfirmed` is `true` in a result you just received. Never offer to confirm a part. Only a person standing at the equipment can do that, in the This One panel on the job.

`partConfirmed: true` means the newest check matched the marked part. It does not mean the equipment is isolated, drained or safe to work on.

## Connect

An organisation or site admin first turns on the app's tools in Atlassian Administration, under **Connected apps**. Then add this remote MCP server:

```
https://mcp.atlassian.com/forge/5a51224e-63f9-48bb-96ce-31699924e5fe
```

You only see jobs that the signed-in user can see in Jira.

## Tools

| Tool | Use it for | Input |
|---|---|---|
| `blocked-jobs` | Jobs in To Do that cannot start yet | None |
| `job-status` | One job | `issueKey`, for example `OPS-12` |
| `near-misses` | Checks that pointed at the wrong part | `days`, 1 to 90, default 7 |

## Reading the results

- `whyBlocked` is written for the worker. Quote it rather than rewording it.
- `lastCheck.result` is `match`, `wrong` or `unsure`. `unsure` means the app could not tell. It is not a wrong part.
- `whatHappened` says where the right part was, seen from where the worker pointed.
- `partConfirmedSince: false` on a near miss means the job still needs somebody. List those first, with the assignee.
- `blockedNow` comes with `near-misses`. It lists every job that cannot start now, in the same shape as `blocked-jobs`. Include it when asked who needs to act.
- `approvedWithoutMatch` has a value when a project admin let the job start although the app could not tell. The part is still not confirmed. Give the reason.
- `samplePhotos: true` means built-in sample photos were used, not real equipment. Say so.
- `count` is the total and `shown` is how many are listed, at most 50. If they differ, say the list is cut short.

## Examples

**"Can they start OPS-12?"** Call `job-status`. If `whyBlocked` has a value, answer no and quote it. If `approvedWithoutMatch` has a value, say an admin approved the start and the part was not confirmed.

**"What went wrong this week?"** Call `near-misses`. Start with jobs where `partConfirmedSince` is `false`, and name the assignee.

**"Mark OPS-12 as confirmed."** Decline. Explain that someone at the equipment has to check the part in the This One panel.
