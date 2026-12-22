# Sample photos

**This is a computer-made demo scene. It is not evidence of accuracy.** No camera took these photos.
They exist so that anyone without two matching valves nearby can try This One. Accuracy on real
photos is measured separately, in `bench/`.

The room has two valves built by the same code, with the same paint and the same texture. Nothing on
a valve itself tells them apart. Only what is around it does.

## Files

| File | What it shows |
| --- | --- |
| `mark.jpg` | The supervisor's photo. Circle the **left** valve. |
| `check-left.jpg` | The worker stands to the left and closer, phone slightly tilted. |
| `check-low.jpg` | The worker is lower down and to the right. |
| `check-dim.jpg` | The worker stands further back, with most of the ceiling light gone. |
| `check-side.jpg` | The worker stands far round to the right, a hard angle. |
| `other-place.jpg` | Another corner of the building with the same kind of valve. It should be refused. |
| `scene.json` | Where the two valves really are in each photo, in pixels. |
| `verify.mjs` | Runs the real engine on every photo. |
| `render/` | The code that makes the photos. |

`scene.json` positions are the centre of each handwheel, projected through the same camera that made
the photo. `right` is the marked valve and `wrong` is its twin. Both are `null` for the other place.

## Check them

```sh
npm install
node samples/verify.mjs
```

For each photo it prints the answer when the worker aims at the right valve, the answer when they aim
at the wrong one, and how far the engine's position is from the true one. It fails if the right valve
is called wrong, the wrong valve is called a match, or the other place is accepted. "Unsure" does not
fail, but it is listed.

Measured with the engine in app version 3.6.0:

| Photo | Aim at the right valve | Aim at the wrong valve | Position error |
| --- | --- | --- | --- |
| `check-dim.jpg` | match | wrong, go left | 1.7 px |
| `check-low.jpg` | match | wrong, go left | 11.3 px |
| `check-left.jpg` | unsure (`changed`) | unsure (`changed`) | 10.5 px |
| `check-side.jpg` | unsure (`changed`) | unsure (`changed`) | 23.1 px |
| `other-place.jpg` | unsure (`different-place`) | | |

To see wrong and then match, use `check-dim.jpg`. `check-low.jpg` also works, but it is refused if the
circle on `mark.jpg` is a little off the hub. `check-left.jpg` and `check-side.jpg` are harder views.

## Make them again

```sh
cd samples/render
npm install
node render.mjs --only mark --samples 350
node render.mjs --only check-left --samples 200
```

The other photos also use 200 samples. The room, wear, camera grain and light sampling all come from
fixed seeds. A different graphics card, browser version or set of fonts can still change individual
pixels. It needs Chrome or a Playwright Chromium; set `CHROME_PATH` to choose one. Rendering is heavy
on the graphics card. `--rest 120` leaves longer gaps, and `--samples 24` makes a quick, grainy draft.

## Choices made for this scene

The first version had long-stemmed valves and cameras closer to the wall. The engine followed the wall
behind the wheel instead of the wheel. In grainy drafts it was 66 to 93 px off in three of the four
photos of the marked place, and it refused all four. The published scene uses compact valves and stands further back. The engine and its limits were
not changed for it. A part that sticks out far from what is behind it is still a hard case.

## Licence

Every shape, texture, sign and label is made by the code in `render/`. No photos, models or textures
from anyone else are used, and no real brands appear. The photos are covered by this repository's MIT
licence. The renderer uses three.js, three-gpu-pathtracer, three-mesh-bvh and esbuild (MIT), and
playwright-core and sharp (Apache-2.0). Their code is not part of the photos.
