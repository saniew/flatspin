---
name: flatspin
description: Makes a flat SVG icon or logo turn like a solid object, with no 3D engine, as a canvas on a web page or as a video. Use when someone asks to spin, rotate or turn an icon or logo in 3D, wants a "fake 3D" or "not 3D" icon animation, or asks for Flatspin by name.
---

# Flatspin

Flatspin turns a flat SVG like a solid thing. It draws one flat colour on a 2D canvas. There is no WebGL, no mesh and no dependency: the whole engine is [flatspin.js](flatspin.js), under 300 lines.

## How it works

Know this before you change anything, because it explains every limit below.

1. The SVG is drawn once and read as rows of pixels.
2. Every part of the shape gets a depth, front to back, from how thick the shape is at that place. A dot becomes a ball, a bar becomes a rod.
3. To turn the icon, each row is redrawn as a flat bar whose width is the shadow of that row seen from above at that angle. Nothing else is drawn.
4. A small enclosed hole (an eye, a lens, a keyhole) is painted on the front and the back of the body and rides round with it. A large one (the inside of an outline icon) goes through.

## Steps

1. **Get the SVG as text.** Any SVG that a browser can draw as an image works: fills, strokes, several paths. It must not load outside files.
2. **Pick the depth.**
   - `plate` (the default) gives every part the same thickness, so the icon turns like a thick plate with soft edges. This reads for any icon. Use it unless the next line applies.
   - `round: true` makes each part as deep as it is wide. Use it only for soft, solid shapes with no thin parts: a heart, a cloud, a blob-like logo. Sharp or thin icons (a star, a bolt, a gear, an arrow) turn into lumps. Never pick it for those.
3. **Put it on a page.** Copy `flatspin.js` next to the page and add:

   ```html
   <canvas id="icon" style="width:240px;height:240px"></canvas>
   <script src="flatspin.js"></script>
   <script>
     flatspin.spin(document.getElementById("icon"), svgText, { size: 160, colour: "#181512" });
   </script>
   ```

   `spin()` plays one eased turn, rests, and repeats. It shows a still icon when the visitor asks for reduced motion.

   For small icons inside a page, such as a feature section or a nav, do not loop them. Add `hover: true, drag: true` to the options: the icon rests flat, makes one turn when the mouse comes over it, and can be grabbed and flicked, after which it slows and settles flat. Use one canvas per icon, about 1.4 times the icon's `size`, so the turn has room. On a phone a sideways swipe turns it and vertical swipes still scroll the page. Keep the looping default for one large hero icon.

   For your own motion, pass `turn: (t) => degrees`, or call `flatspin.load()` and `icon.draw(ctx, x, y, degrees, colour)` each frame. All options are listed at the top of `flatspin.js`.
4. **Or make a video.** `node render.mjs icon.svg out.mp4` renders one loop frame by frame. It needs Playwright and ffmpeg. Flags: `--round`, `--plate 0.2`, `--size 1080`, `--colour "#181512"`, `--ground "#FFFFFF"`, `--seconds 3`, `--fps 60`.
5. **Look before you hand it over.** Check a frame near 30, 60 and 90 degrees (`icon.draw` with those angles, or stills from the video). The icon should stay readable until it is nearly edge-on. If it does not, go back to step 2 and use plate, or a smaller `plate` value.

## Limits, say them plainly

- **One flat colour.** A multi-colour icon becomes its silhouette. Gradients and shading are lost.
- **Edge-on it is a bar.** At 90 degrees any icon is a plain upright shape for a moment. That is the look, not a bug. Keep the turn moving through it.
- **It turns about the upright axis only.** No tilt, no tumble, no perspective.
- **Very detailed icons lose detail.** Inner detail smaller than about a twentieth of the icon will flicker or vanish in the turn.
- **Wordmarks read badly.** Letters turn as separate rods. Use it on the symbol, not the name.

## Do not

- Do not swap in a CSS `rotateY` or a 3D library and call it Flatspin. The point is that it is flat.
- Do not add shadows, gloss or gradients to "help" the depth. The turn carries it.
- Do not use someone's logo without the right to. Flatspin's MIT licence covers the code, not the artwork you feed it.

## Credits

Made by Jakub Saniewski ([@JakubSaniew](https://x.com/JakubSaniew)) at [Boski](https://boski.com). MIT licence.
