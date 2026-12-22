# Judge guide

[Watch the demo video](https://youtu.be/jWpVWSlN7c0) (2 min 44 s) first, or follow the steps below.

You can follow this alone, on a computer, with the sample photos built into the app. There is nothing to download. You mark a valve on a Jira job, check the wrong valve, check the right one, and then start the job. A [phone route](#try-it-with-a-phone) follows.

**What has been seen working in Jira,** on the developer's own site, mostly with the production version:

| Step | Status in Jira |
|---|---|
| 1. Install the app | Installed by its developer. Installing from another account is unproven. |
| 2 to 8. Block, mark, catch the wrong part, confirm, start | Seen working |
| 8. Approve without a match | The form opens in Jira. Submitting it is unproven there, but works in a browser test |
| 9. Dashboard | Seen working |
| 10. Rovo | Seen working |
| 10. Outside MCP client | Seen working, with one client |
| 11. Warning from a nearby job | Seen working |
| Phone route, right part recognised | Seen working |
| Phone route, wrong part caught | Unproven |

- [What you need](#what-you-need)
- [1. Install the app](#1-install-the-app)
- [2. Add the start gate](#2-add-the-start-gate)
- [3. Open a job and add the panel](#3-open-a-job-and-add-the-panel)
- [4. Mark the right part](#4-mark-the-right-part)
- [5. Try to start the job](#5-try-to-start-the-job)
- [6. Check the wrong part](#6-check-the-wrong-part)
- [7. Check the right part](#7-check-the-right-part)
- [8. Start the job](#8-start-the-job)
- [9. Open the dashboard](#9-open-the-dashboard)
- [10. Ask Rovo](#10-ask-rovo)
- [11. See the warning on a connected job](#11-see-the-warning-on-a-connected-job)
- [Try it with a phone](#try-it-with-a-phone)
- [If something is off](#if-something-is-off)

## What you need

- A Jira Cloud site where you are an admin. If you were given access to a site that already has the app, skip step 1.
- Nothing else. The sample photos are in the app, behind **Try with sample photos**.

The photos show a computer-made room with two identical red valves. The **left** valve, under the blue WATER label, is the right one. The **right** valve, above the white RETURN label, is the wrong one. They go through the same comparison, server rules and start gate as real photos. They say nothing about the app's accuracy.

## 1. Install the app

**With an installation link.** Open the link, choose your site, choose Jira and accept the permissions. You must be an admin of that site. One permission, reading connected jobs from Teamwork Graph, needs an organisation admin.

**From the code.** You need Git, access to this repository, an Atlassian account and a Node.js version the Forge CLI supports. Atlassian [currently lists](https://developer.atlassian.com/platform/forge/getting-started/) 22.x (22.23.4 or later) and 24.x (24.22.1 or later).

```bash
git clone https://github.com/subheeksh5599/this-one.git
cd this-one
npm ci
npm test
npm run build
```

Then deploy your own copy:

```bash
npm install -g @forge/cli
forge login
forge register
forge deploy
forge install
```

`forge register` gives the copy its own app ID and changes `app.id` in `manifest.yml`. For `forge install`, choose Jira and enter your site address.

The first block was run from a fresh clone. The Forge block was not run for this guide.

## 2. Add the start gate

The app cannot block a job until its rule, **Right part confirmed**, is on the transition that starts work. That is usually the one into In Progress. These steps were checked against Atlassian's pages on 22 December 2026.

To see which kind of space you have, select **More actions (•••)** next to its name. The details are at the bottom of the menu.

In a team-managed space ([Atlassian's steps](https://support.atlassian.com/jira-software-cloud/docs/add-or-remove-workflow-rules-in-team-managed-projects/)):

1. Next to the space name, select **More actions (•••)**, then **Space settings**, then **Work types**.
2. Select the work type you will use, then **Edit workflow**.
3. In the toolbar, select **Rules**. Choose **Right part confirmed**, then **Select**.
4. Under **For transition**, pick the transition into In Progress. Select **Add**.
5. Save the workflow with **Update workflow**.

In a company-managed space ([Atlassian's steps](https://support.atlassian.com/jira-cloud-administration/docs/edit-an-issue-workflow/)):

1. Select **Settings**, then **Work items**, then **Workflows**.
2. Find the workflow your space uses. Select **More actions (•••)**, then **Edit**.
3. Select the line or label of the transition into In Progress.
4. In the **Rules** panel, select **Add**. Look under **Validate details** for **Right part confirmed**, then select **Add**.
5. Select **Update workflow** to publish it.

If several transitions lead into In Progress, add the rule to each one. Leave the Create transition alone. A new job has no mark yet, so the rule would refuse it.

Atlassian marks this kind of rule as [Preview](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/). The app's manifest offers it to both kinds of space.

## 3. Open a job and add the panel

1. Open or create a job that is still in To Do.
2. Find **This One** among the app buttons on the job and select it. Jira shows app panel buttons only to people who can edit the job.

The panel opens on **Mark the right part**.

## 4. Mark the right part

Select **Try with sample photos**. The app marks the left valve for you.

The panel should say **This job cannot start yet**, with "Check the part with your phone before starting this job."

To mark your own photo instead, select **Use camera** or **Choose a photo**, tap the part, then select **Save mark**.

## 5. Try to start the job

Move the job to In Progress. Jira should refuse and show the same message. If the job moves, the rule from step 2 is not on that transition.

## 6. Check the wrong part

1. Select **Check the part**. A worker's photo opens with the cross already on the wrong valve.
2. Select **Check this part**. The first check loads the matching library, about 10.8 MB, so it takes longer.

Expected answer: **Not this one**, "The marked part is to the left." The marked valve is circled.

The app also tries to add a near miss comment to the job, starting with "Sample photos." If that works, the answer screen says so. Repeats within two minutes add no comment.

## 7. Check the right part

1. Select **Check again**.
2. Tap the valve on the **left**, then select **Check this part**.

Expected answer: **This one**, "The job can start." Select **Done** and the panel should say **Right part confirmed**.

## 8. Start the job

Move the job to In Progress again. This time Jira should allow it.

To see the gate close again, move the job back to To Do and repeat step 6. The newest check decides, so a wrong check after a match blocks the job.

To see a refusal, select **Check again**, then **Try a photo of another room**, then **Check this part**. It shows the same kind of valve somewhere else. The answer should be **I can't tell from here**, and the job is blocked again.

To see what happens when dirt or bad light keeps the app from telling, select **Approve without a match** on that same screen. As a project admin you can choose a reason and let the job start. The panel then says **Approved without a match**, never confirmed, and a comment from you records it. The next check cancels it.

## 9. Open the dashboard

Open **Part checks** from the Apps menu. It lists the marked jobs you can see, from at most 500. The filters are **All**, **Wrong part**, **Not clear**, **Not checked**, **Approved**, **Confirmed** and **Finished**. A filter with no jobs in it is hidden. Select a job to see its last check beside the marked part.

## 10. Ask Rovo

This needs a site with Rovo turned on. Open **Chat** in Jira's navigation bar, select **Agents**, find **This One** and ask:

- "Which jobs can't start yet?"
- "What went wrong this week, and who needs to act?"
- "Why is this job blocked?"

The agent can only read. It should decline if you ask it to confirm a part. Its list covers marked jobs that are still in To Do, so mark a second job and leave it unchecked if you want something in it.

For an outside MCP client, an organisation or site admin first turns on the app's tools:

1. In Atlassian Administration, open **Apps**, then **Sites**, then your site, then **Connected apps**.
2. Open the details of This One and turn on its tools.
3. In the client, add the remote server `https://mcp.atlassian.com/forge/<app UUID>`. The UUID is the last part of `app.id` in `manifest.yml`.
4. Approve the access request and ask which jobs are blocked.

Atlassian describes this [on the Rovo MCP page](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/).

## 11. See the warning on a connected job

1. Create a second job and link it to the first one, where you checked the wrong valve.
2. Open **This One** on the second job and select **Try with sample photos**.

The panel should say **Mixed up before**, with the key of the first job. The app asks Teamwork Graph for connected and recent jobs in the same space, and also reads Jira's own links. Sample jobs are only compared with sample jobs. If nothing is found, the panel leaves the warning out.

## Try it with a phone

You need two similar parts close together, such as two valves or two drawer handles, with plenty of other detail around them. Recognising the right part has been seen working on one phone.

1. On a computer, open a job and add the **This One** panel, as in step 3.
2. Open the same job in the phone's **web browser** and sign in. Don't use the Jira mobile app: Atlassian [lists Forge apps as unsupported there](https://jira.atlassian.com/browse/JRACLOUD-95236).
3. In the panel, select **Use camera**, allow the camera, stand back so both parts and their surroundings are in view, and select **Take photo**. Tap the right part and select **Save mark**.
4. Select **Check the part**, then **Use camera**. Wait while the checker loads.
5. Stand close to where you took the marked photo. Put the **wrong** part in the ring and move slowly to one side. Expected answer: **Not this one**, with a direction.
6. Put the **right** part in the ring and move slowly again. Three dots fill as frames agree. Expected answer: **This one**.
7. Select **Confirm this part**. The panel should say the job can start.

The app needs some movement between frames, so a phone held perfectly still gets "Move a little". If you hold on the wrong part for over a second, the screen says **Near miss logged on this job**, and a comment appears on the job.

## If something is off

| What you see | What to do |
|---|---|
| I can't tell from here | Read the advice under it. With the samples, tap closer to the middle of the wheel. With your own photos, stand closer to where the marked photo was taken and keep more of the surroundings in view. |
| "The marked part is outside this photo" | Step back until the marked part is in the picture. |
| "Another part here could look the same" | Step back so more of the area is in the photo. |
| The live check stays on "Looking" | Go back and use **Choose a photo** with a photo taken from the same place. |
| "The camera is not available here" | Select **Choose a photo**. |
| "You do not have permission to do that on this job" | Marking needs Edit Issues, checking needs Transition Issues. |
| "The mark changed while you were checking" | Someone replaced the mark. Reload the job and check again. |
| "This One could not read the check, so the job stays blocked" | The rule could not reach Jira or storage. Try the move again. |

[LIMITS.md](LIMITS.md) lists the known weak spots, including how a check could be forged.
