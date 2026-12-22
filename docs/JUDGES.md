# Judge guide

You can follow this alone. You mark a part on a Jira job, check the wrong part, check the right one, and then start the job.

Status: the app is deployed to a Forge development environment and installed on one demo site. The panel, the start gate on a real transition, the near miss comment, the Rovo agent, the MCP tools and a real phone camera have **not yet been tested**. The steps below come from the code. Where the screen depends on Jira itself, the wording may differ.

- [What you need](#what-you-need)
- [1. Install the app](#1-install-the-app)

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
