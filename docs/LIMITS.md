# Limits

Where This One fails, what it refuses to answer, and which parts of a check the server can trust. The rules behind each answer are in [ARCHITECTURE.md](ARCHITECTURE.md).

A match means the worker's photo and aim agreed with the marked photo under the rules in `engine/rules.js`. It says nothing about whether the equipment is isolated, drained or safe to open, and it does not replace a permit, a lockout or a tag.

## Not yet proven

The main path has been seen working in Jira on one site, by the people who built it: marking, catching the wrong part with the sample photos, the near miss comment, the start gate blocking and then allowing a job, the dashboard, the Rovo agent, an outside MCP client and the warning from a nearby job. A live phone check has recognised the marked part, with one phone.

Nobody has seen these work on a real site yet:

- the wrong part being caught with a live phone camera in Jira
- the app installed from another account
- the photo check before marking, which sample photos skip
- an approval without a match being submitted. The form has been opened in Jira

Teamwork Graph listed no links between two linked jobs in our test, and it refuses queries that name a kind of link. The app therefore reads links from Jira as well.

Poor light, glare, motion blur and dirty lenses have not been tested with a phone either.

The unit tests cover the decision rules, the live lock, the start gate and how the dashboard sorts jobs, with a fake store and made-up data. They load the Forge packages, but they do not call Jira or Forge storage, and they do not run a browser or OpenCV.

## Where the matching fails

It refuses often. In [`bench/results/latest.json`](../bench/results/latest.json) the engine declined 1071 of 1224 trials on the `pipes` scene, 1820 of 2640 on `office` and 5617 of 7152 on `electro`. Many photo pairs taken from very different angles end in "I can't tell from here". The worker has to stand close to where the marked photo was taken.

It needs detail around the part. At least 8 nearby matches must agree, and the widest empty side around the mark can be at most 220 degrees. The search reaches 190 pixels from the mark, or 380 when the close surroundings are plain. At least 10 matches farther out must also agree. A valve on a blank wall, a part at the edge of the photo or a close-up with no background will usually be refused.

Two places that look the same can still fool it. The engine tells identical valves apart by what is around them, near and far. If only the close surroundings match, the farther ones should disagree and the answer is a refusal. If a plant has two identical skids with the same pipes, labels and background, everything can match, and a check at the wrong skid could come back as a match. Nothing in the app reads GPS, a barcode or an asset tag. Mark from a position that includes something unique, such as a number plate.

A bad marked photo makes every check fail, so the app looks at it before saving. It refuses a photo that could never pass: too little detail, a blank spot, everything on one side, or nothing farther out. A blurred photo only gets a warning, because some still work. The blur limit comes from blurring our test photos in software, not from real shaky phones. A photo that passes can still lead to refusals later.

Changes at the site cause refusals. New insulation, moved hoses, scaffolding or a repainted part can all leave too little to match, or make the close-up look different.

The circle is the tolerance. An aim anywhere inside the carried circle counts as a match, so a circle drawn around two valves accepts either one. Draw it tightly around one part.

Where the circle is centred matters too. The engine follows the centre point and compares a small close-up around it. With a difficult pair of photos, moving the centre by a few pixels can turn an answer into a refusal.

Depth is approximated. The engine fits a flat (affine) movement to the matches near the mark. When the part sits well in front of or behind its background, a change of viewpoint shifts the two differently and the estimate can drift.

If the right part falls outside the worker's photo, the saved answer is "I can't tell from here", with advice to step back until the part is in view. That case is not logged as a near miss.

## Limits of the live check

- It needs three agreeing frames and some camera movement. A phone on a stand will not lock.
- Agreement between frames catches a wobbling answer. It does not catch a wrong answer that stays the same from frame to frame.
- Jira's content policy blocks the background worker, so the matching runs on the page. The camera picture may pause during each comparison. Speed on a phone in Jira has not been timed.
- A wrong aim is saved only if the worker holds it through three frames, and only once per live session.
- The live screen says "Near miss logged on this job" only after the comment was added. If no such line appears, no new comment was written: it failed, or another near miss on that mark was logged in the last two minutes.
- If the marked part is outside the picture, the live screen can say "Not this one" with a direction, while the server records the check as unclear.

## What the benchmark does not show

- `pipes` and `electro` were used to choose the limits, so their results are optimistic.
- `office` was not used to choose any limit. The search and feature settings changed shortly before that run, without looking at `office`. It is still only one indoor scene.
- One of the 820 answers on `office` and 19 of the 1535 on `electro` were more than 40 pixels off. Wrong answers do happen.
- The reference positions come from the keypoints in ETH3D's `images.txt`. ETH3D computed them from the photos with COLMAP and [says they are not ground truth](https://www.eth3d.net/documentation). The laser scans are not used here.
- Those keypoints sit on spots with visible texture. A smooth handle is harder.
- It measures where the engine places a spot. It does not measure the final match or wrong answer, the live check, the start gate, or anything a person does.
- The photos come from a DSLR, not a phone.
- It runs in Node, so its timings do not predict a phone browser.

## What the server can trust

| Part of a check | Can the server trust it? |
|---|---|
| Which job it belongs to | Yes. The resolver takes the job from Forge's context, not from the request. |
| Who sent it | Yes. The account comes from Forge's context. |
| That the person may do it | Yes. The server asks Jira for the user's permission before each job action. |
| Which mark it was made against | Yes. The mark ID must equal the current one, or the check is refused. |
| The time | Yes. The server sets it. |
| The aim point | Partly. It must lie inside the declared photo size, but the worker chooses it. |
| The position found and the six evidence numbers | No. They are computed on the worker's device. |
| That the photo shows those numbers | No. The server never opens the photo or repeats the matching. |
| That the photo is new and taken on site | No. "Choose a photo" accepts any image, including an old one. |

### Forged numbers

Matching happens on the worker's device. A determined user with permission to transition the job could call the resolver with an invented position and invented evidence, and the server would record a match and open the gate.

The server applies the decision rules itself, so sending `verdict: "match"` alone achieves nothing, and weak or missing numbers become "unsure". That stops a broken or careless client. It does not stop someone who knows which numbers to send. The evidence numbers are not stored with the check either, so a later reviewer has the photo, the aim and the answer, but not the numbers behind it.

The app is a check for honest mistakes. It is not a defence against a worker who wants to get around it.

## Limits of the start gate

- The gate exists only where an admin has added the "Right part confirmed" validator to a workflow transition. Without it, the panel can say "This job cannot start yet" while Jira lets the job start.
- It is checked at the moment of the transition. If a later check is wrong, a job that has already started stays started.
- A project admin can approve a start when the last check was unclear. That is a person's decision, not a match, and the app cannot tell whether it was right. The admin can also be the person who did the check.
- A match does not expire. It lasts until someone changes the mark or makes a newer check.
- The person who marks the part can also make the check. The app does not require two people.
- If the app cannot read Jira or its storage, the job stays blocked. An outage therefore stops work until it ends or an admin removes the validator.
- Two checks saved at the same instant can overwrite each other, because the history is read and then written back as one list.

## Limits of the near miss log

- Only a "wrong part" answer is logged. Refusals are not.
- Each mark gets at most one comment every two minutes. Other wrong checks in that time are saved without a comment.
- If Jira refuses the comment, the check is still saved and the worker is not told that logging failed. The two minutes still count, so the next wrong check in that time adds no comment either.
- The comment says the job stays blocked. That is only true if the validator is on the transition.
- "Near miss" here means a photo check pointed at the wrong part. It is not evidence that anyone was about to be hurt.

## Storage and scale

- Nothing deletes photos. Replaced marks, and checks that drop out of the history, leave their photos in Forge storage.
- Each job keeps its 20 newest checks.
- The dashboard and the blocked jobs tool read at most 500 marked jobs. Later ones are left out without a warning.
- The blocked jobs tool returns at most 50 jobs, and also reports how many it found.
- Jobs without a mark never appear on the dashboard or in the blocked jobs list, even when the validator is blocking them.
- Browser failures are logged as text and numbers, never as photos. A failure can only be traced from that short line.
- The app needs a connection. There is no offline mode.
- The matching library is about 10.8 MB before compression, and loads the first time someone runs a check.
