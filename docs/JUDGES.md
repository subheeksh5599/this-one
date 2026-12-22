# Judge guide

You can follow this alone. You mark a part on a Jira job, check the wrong part, check the right one, and then start the job.

Status: the app is deployed to a Forge development environment and installed on one demo site. The panel, the start gate on a real transition, the near miss comment, the Rovo agent, the MCP tools and a real phone camera have **not yet been tested**. The steps below come from the code. Where the screen depends on Jira itself, the wording may differ.

- [What you need](#what-you-need)
- [1. Install the app](#1-install-the-app)
- [2. Add the start gate](#2-add-the-start-gate)
- [3. Open a job and add the panel](#3-open-a-job-and-add-the-panel)
- [4. Mark the right part](#4-mark-the-right-part)

## What you need

- A Jira Cloud site where you are an admin. If you were given access to a site that already has the app, skip step 1.
- Two photos of the same place, taken a small step apart. The place should hold two similar objects, such as two valves or two drawer handles, with plenty of other detail around them.

Call them photo A and photo B. Both objects should be in both photos. You can take them with a phone and upload them from a computer, because every camera screen also has a **Choose a photo** button.

## 1. Install the app

You need Git, access to this repository, an Atlassian account and a Node.js version the Forge CLI supports. Atlassian [currently lists](https://developer.atlassian.com/platform/forge/getting-started/) 22.x and 24.x.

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

The app cannot block a job until its rule is on the transition that starts work, usually To Do to In Progress.

In a team-managed space:

1. Next to the space name, open **More actions (•••)**, then **Space settings**, then **Work types**.
2. Pick the work type and select **Edit workflow**.
3. Select **Rules**, choose **Right part confirmed**, and pick the transition that starts work.
4. Add the rule and save the workflow.

In a company-managed space, edit the workflow, select the same transition and add **Right part confirmed** as a validator.

Leave the Create transition alone. A new job has no mark yet, so the rule would refuse it.

## 3. Open a job and add the panel

1. Open or create a job that is still in To Do.
2. Find **This One** among the app buttons on the job and select it. Jira shows app panel buttons only to people who can edit the job.

The panel opens on **Mark the right part**.

## 4. Mark the right part

1. Select **Choose a photo** and pick photo A, or select **Use camera** and then **Take photo**.
2. Drag from the middle of one object outwards. Keep the circle tight, because anything inside it will count as the right part.
3. Add a note if you like, then select **Save mark**.

The panel should say **This job cannot start yet**, with "Check the part with your phone before starting this job."
