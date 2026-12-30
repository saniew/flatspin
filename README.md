# Flatspin

**Your icons can do this.** Flatspin turns a flat SVG icon like a solid object, with no 3D engine. No WebGL, no meshes, no dependencies. One file, under 300 lines, drawing one flat colour on a 2D canvas.

Made by Jakub Saniewski ([@JakubSaniew](https://x.com/JakubSaniew)) at [Boski](https://boski.com).

Try it with your own icon at [boski.com/flatspin](https://www.boski.com/flatspin).

## Use it with an agent

Flatspin is an agent skill. Copy [`skills/flatspin`](skills/flatspin) into your agent's skills folder:

```sh
git clone https://github.com/saniew/flatspin
cp -r flatspin/skills/flatspin .claude/skills/flatspin   # Claude Code; other agents have their own folder
```

Then ask:

> Use the Flatspin skill to make this icon turn like a solid object.

The skill tells the agent how to pick the depth, how to put the icon on a page or render a video, and what the limits are.

## Use it in code

Copy [`flatspin.js`](flatspin.js) next to your page.

```html
<canvas id="icon" style="width:240px;height:240px"></canvas>
<script src="flatspin.js"></script>
<script>
  flatspin.spin(document.getElementById("icon"), svgText, { size: 160, colour: "#181512" });
</script>
```

`spin()` plays one eased turn, rests, and repeats.

### Turn on hover, grab and flick

For small icons on an ordinary page, such as a feature section, let them rest flat and move only when someone touches them:

```html
<div class="features">
  <div><canvas data-icon="lightning.svg" style="width:64px;height:64px" aria-hidden="true"></canvas><h3>Fast</h3></div>
  <div><canvas data-icon="heart.svg" style="width:64px;height:64px" aria-hidden="true"></canvas><h3>Loved</h3></div>
  <div><canvas data-icon="key.svg" style="width:64px;height:64px" aria-hidden="true"></canvas><h3>Private</h3></div>
</div>
<script src="flatspin.js"></script>
<script>
  for (const canvas of document.querySelectorAll("canvas[data-icon]")) {
    fetch(canvas.dataset.icon).then((r) => r.text()).then((svg) =>
      flatspin.spin(canvas, svg, { size: 44, colour: "#181512", hover: true, drag: true }));
  }
</script>
```

- `hover: true` makes one turn when the mouse comes over the icon.
- `drag: true` lets a mouse or a finger turn it. A flick keeps its speed, slows down and settles on the flat front.
- Use either or both. With neither, `spin()` loops by itself as before.
- On a phone a sideways swipe turns the icon and an up-and-down swipe still scrolls the page. A tap does nothing.
- With reduced motion on, hover does nothing, the icon follows a drag, and it returns to flat at once on release.

The full page is [`examples/features.html`](examples/features.html).

### Your own motion

Pass `turn: (t) => degrees` to `spin()`, or draw each frame yourself:

```js
const icon = await flatspin.load(svgText, { size: 320 });
icon.draw(ctx, x, y, degrees, "#181512");   // x: the upright axis, y: the top
```

| Option | What it does |
|---|---|
| `plate` | The most depth any part gets, as a share of the icon's size. `0.2` by default. The icon turns like a thick plate with soft edges. Reads for any icon. |
| `round` | `true` removes the limit: every part is as deep as it is wide, so a disc becomes a ball. Only for soft, solid shapes. |
| `holes` | `"auto"` (default), `"paint"` or `"through"`. |
| `size` | The icon's longer side, in CSS pixels. |
| `scale` | Rows per CSS pixel. `2` by default. |
| `hover` | `spin()` only. `true`: rest flat, one turn when the mouse comes over. |
| `drag` | `spin()` only. `true`: rest flat, turn under the mouse or a finger, flick to spin. |

To render a video: `node skills/flatspin/render.mjs icon.svg out.mp4` (needs Playwright and ffmpeg).

## How it works

1. The SVG is drawn once and read as rows of pixels.
2. Every part of the shape gets a depth, front to back, from how thick the shape is at that place. A dot becomes a ball, a bar becomes a rod.
3. To turn the icon, each row is redrawn as a flat bar. Its width is the shadow of that row, seen from above, at that angle.
4. A small enclosed hole, like an eye or a lens, is painted on the front and back of the body and rides round with it. A large one goes through.

## Limits

- One flat colour. A multi-colour icon becomes its silhouette.
- Edge-on, any icon is a plain upright bar for a moment.
- It turns about the upright axis only. No tilt, no perspective.
- Sharp or thin icons need plate depth. With `round` they turn into lumps.
- Wordmarks read badly. Use it on the symbol.

## What is in here

| Path | What |
|---|---|
| `flatspin.js` | The engine. |
| `skills/flatspin/` | The agent skill: `SKILL.md`, its own copy of the engine, and `render.mjs` for video. |
| `site/` | The drop-in page. |
| `examples/` | The smallest example, a feature section with hover and flick, and four sample icons. |

`skills/flatspin/flatspin.js` is a copy of the root file, so the skill works when copied on its own. Change the root file and copy it over.

## Licence

The code is MIT, see [LICENSE](LICENSE). The Boski name and logo are not covered, and neither are the font and the sample icons, which keep their own licences. See [NOTICE.md](NOTICE.md).
