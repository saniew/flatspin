// The Flatspin page: one stage, one icon, a few switches. The engine is flatspin.js.
const REPO = "https://github.com/saniew/flatspin";                                          // the public repository's address. While empty, the page says it is not public yet and offers no link to it.
const GROUND = "#F4F2EE", INK = "#181512";            // the panel and the icon
const PERIOD = 3, TURN = [0.55, 2.35];                    // seconds per loop, and when in it the turn runs
const HOLD = new URLSearchParams(location.search).has("deg") ? Number(new URLSearchParams(location.search).get("deg")) : null;   // ?deg=35 holds the icon at one angle, for a still
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);
const stage = $("stage"), panel = $("panel"), view = $("view"), ctx = view.getContext("2d"), note = $("note");
const state = { svg: SAMPLES[0].svg, sample: 0, round: false, plate: 0.2, icon: null, size: 0 };
const ease = (x) => x * x * (3 - 2 * x), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const loopTurn = (t) => 360 * ease(clamp(((t % PERIOD) - TURN[0]) / (TURN[1] - TURN[0]), 0, 1));

let recording = false;
let t0 = performance.now(), hand = null, back = null, noteTimer = 0;   // hand: degrees while dragged; back: the ease home after letting go
function say(text) { note.textContent = text; note.classList.add("on"); clearTimeout(noteTimer); noteTimer = setTimeout(() => note.classList.remove("on"), 3200); }

function fit() {
  const dpr = Math.min(3, Math.max(2, Math.round(devicePixelRatio || 1)));
  view.width = Math.round(stage.clientWidth * dpr); view.height = Math.round(stage.clientHeight * dpr); view.dpr = dpr;
  return Math.round(Math.min(stage.clientHeight * 0.6, stage.clientWidth * 0.4, 150));
}
async function build() {
  const size = fit();
  try {
    state.icon = await flatspin.load(state.svg, { size, scale: view.dpr, round: state.round, plate: state.plate });
    state.size = size;
  } catch (e) { say("That file did not draw as an SVG."); }
  paint(performance.now());
  buildShows().then(() => paintShows(HOLD != null ? HOLD : HOW.hold));
}
function angle(now) {
  if (HOLD != null) return HOLD;
  if (hand != null) return hand;
  if (back) { const p = clamp((now - back.at) / 450, 0, 1); if (p >= 1) { back = null; t0 = now; return 0; } return back.from + (back.to - back.from) * (1 - Math.pow(1 - p, 3)); }
  return STILL ? 0 : loopTurn((now - t0) / 1000);
}
function paint(now, deg) {
  const g = [GROUND, INK], d = view.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = g[0]; ctx.fillRect(0, 0, view.width, view.height);
  if (!state.icon) return;
  ctx.scale(d, d);
  state.icon.draw(ctx, stage.clientWidth / 2, (stage.clientHeight - state.icon.height) / 2, deg == null ? angle(now) : deg, g[1]);
}
(function tick(now) { if (!recording) paint(now); requestAnimationFrame(tick); })(performance.now());

// ---------- getting an SVG in ----------
function take(text, from) {
  const at = text.indexOf("<svg");
  if (at < 0) { say("That is not an SVG."); return; }
  state.svg = text.slice(at); state.sample = from == null ? -1 : from; t0 = performance.now(); back = null;
  [...$("tiles").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === state.sample)));
  build();
}
const read = (file) => { if (!file) return; if (file.size > 2e6) { say("That file is over 2 MB."); return; } file.text().then((t) => take(t)); };
SAMPLES.forEach((s, i) => {
  const b = document.createElement("button"); b.setAttribute("aria-label", s.name); b.setAttribute("aria-pressed", String(i === 0));
  b.innerHTML = s.svg;                                     // the page's own sample icons, never a visitor's file
  b.addEventListener("click", () => take(s.svg, i)); $("tiles").append(b);
});
$("pick").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", (e) => { read(e.target.files[0]); e.target.value = ""; });
addEventListener("dragover", (e) => { e.preventDefault(); panel.classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) panel.classList.remove("over"); });
addEventListener("drop", (e) => { e.preventDefault(); panel.classList.remove("over"); read(e.dataTransfer.files[0]); });
addEventListener("paste", (e) => { const t = e.clipboardData.getData("text"); if (t && t.includes("<svg")) take(t); else if (e.clipboardData.files[0]) read(e.clipboardData.files[0]); });

// ---------- the switches ----------
function depth(round) {
  state.round = round; $("plate").setAttribute("aria-pressed", String(!round)); $("round").setAttribute("aria-pressed", String(round));
  build();
}
$("plate").addEventListener("click", () => depth(false));
$("round").addEventListener("click", () => depth(true));

// ---------- turning it by hand ----------
let drag = null;
stage.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, from: angle(performance.now()) }; hand = drag.from; back = null; stage.setPointerCapture(e.pointerId); stage.classList.add("grab"); });
stage.addEventListener("pointermove", (e) => { if (drag) hand = drag.from + (e.clientX - drag.x) * 0.7; });
const drop = () => { if (!drag) return; drag = null; stage.classList.remove("grab"); back = { at: performance.now(), from: hand, to: Math.round(hand / 360) * 360 }; hand = null; };
stage.addEventListener("pointerup", drop); stage.addEventListener("pointercancel", drop);
let resize = 0; addEventListener("resize", () => { clearTimeout(resize); resize = setTimeout(build, 120); });

// ---------- saving one loop as a video ----------
$("save").addEventListener("click", async () => {
  if (recording || !state.icon) return;
  const type = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) { say("This browser cannot record a canvas."); return; }
  recording = true; $("save").disabled = true; $("save").textContent = "Recording";
  const rec = new MediaRecorder(view.captureStream(60), { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(); const start = performance.now();
  await new Promise((r) => (function f(now) { const t = (now - start) / 1000; paint(now, loopTurn(Math.min(t, PERIOD - 0.001))); t < PERIOD ? requestAnimationFrame(f) : r(); })(start));
  rec.stop(); await done;
  const blob = new Blob(parts, { type: type.split(";")[0] }), filename = "flatspin." + (type.includes("mp4") ? "mp4" : "webm");
  recording = false; t0 = performance.now(); $("save").disabled = false; $("save").textContent = "Save video";
  try {
    await saveFile(filename, blob);
    say("Saved one loop.");
  } catch (e) { say("The video was not saved."); }
});
build();

// ---------- get it ----------
async function saveFile(filename, blob) {
  const dl = window.claude && window.claude.use ? await Promise.race([window.claude.use("downloads"), new Promise((r) => setTimeout(() => r(null), 1500))]) : null;
  if (dl) return dl.save({ filename, data: blob });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function copyFrom(button, text) {
  const was = button.textContent;
  navigator.clipboard.writeText(text).then(() => { button.textContent = "Copied"; }, () => { button.textContent = "Copy failed"; }).then(() => setTimeout(() => { button.textContent = was; }, 1600));
}
const PROMPT = REPO
  ? "Install the Flatspin skill from " + REPO + " and use it to make my icon turn like a solid object. Use plate depth unless the icon is a soft, solid shape. Show me a frame at 30, 60 and 90 degrees before you finish. My SVG:"
  : "Use the Flatspin skill I am pasting below to make my icon turn like a solid object. Use plate depth unless the icon is a soft, solid shape. Show me a frame at 30, 60 and 90 degrees before you finish. My SVG:";
$("copyPrompt").addEventListener("click", (e) => copyFrom(e.currentTarget, PROMPT));
// The skill and the engine as one paste, fetched ahead so the copy happens inside the click.
let SKILL = "";
Promise.all([fetch("../skills/flatspin/SKILL.md").then((r) => r.text()), fetch("../flatspin.js").then((r) => r.text())]).then(([skill, engine]) => { SKILL = skill + "\n\n## flatspin.js\n\nSave this next to the skill as `flatspin.js`.\n\n```js\n" + engine + "```\n"; }).catch(() => {});
$("copySkill").addEventListener("click", (e) => { if (SKILL) copyFrom(e.currentTarget, SKILL); else say("The skill file did not load."); });
$("copyCode").addEventListener("click", (e) => copyFrom(e.currentTarget, '<canvas id="icon" style="width:240px;height:240px"></canvas>\n<script src="flatspin.js"></script>\n<script>\n  flatspin.spin(document.getElementById("icon"), svgText, { size: 160 });\n</script>'));
$("getEngine").addEventListener("click", () => fetch("../flatspin.js").then((r) => r.blob()).then((b) => saveFile("flatspin.js", b)).catch(() => say("The file was not saved.")));
if (REPO) $("repo").href = REPO; else { const s = document.createElement("span"); s.className = "off"; s.textContent = "Repository not public yet"; $("repo").replaceWith(s); }

// ---------- how it works: small live drawings, made by the engine itself ----------
// The three steps show the icon on the stage. Plate and Round show one soft shape, where the difference is plain.
const HOW = { tilt: 40, pitch: 7, thick: 1.5, soft: SAMPLES[1].svg, hold: 32 };   // the camera's tip, the rows' spacing, the shape for the pair, the angle when motion is reduced
const shows = { steps: null, plate: null, round: null, seen: false };
const showCanvas = (id) => { const c = $(id), d = 2; c.width = c.clientWidth * d; c.height = c.clientHeight * d; return c; };
async function buildShows() {
  const box = $("h1"), size = Math.round(Math.min(box.clientHeight * 0.66, box.clientWidth * 0.5));
  try {
    shows.steps = await flatspin.load(state.svg, { size, scale: 2, round: state.round, plate: state.plate });
    if (!shows.plate) { const m = $("m1"), ms = Math.round(Math.min(m.clientHeight * 0.6, m.clientWidth * 0.4)); shows.plate = await flatspin.load(HOW.soft, { size: ms, scale: 2 }); shows.round = await flatspin.load(HOW.soft, { size: ms, scale: 2, round: true }); }
  } catch (e) {}
  ["h1", "h2", "h3", "m1", "m2"].forEach(showCanvas);
}
function paintShows(deg) {
  if (!shows.steps || !shows.plate) return;
  const each = (id, icon, how) => { const c = $(id), g = c.getContext("2d"), w = c.clientWidth, h = c.clientHeight; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.scale(2, 2); how(g, w / 2, (h - icon.height) / 2, icon); };
  const cut = { pitch: HOW.pitch, colour: INK, ground: "#FFFFFF", line: 1.25 };
  each("h1", shows.steps, (g, x, y, i) => i.draw(g, x, y, deg, INK, { pitch: HOW.pitch, thick: HOW.thick }));
  each("h2", shows.steps, (g, x, y, i) => i.slices(g, x, y, deg, HOW.tilt, cut));
  each("h3", shows.steps, (g, x, y, i) => i.draw(g, x, y, deg, INK));
  each("m1", shows.plate, (g, x, y, i) => i.slices(g, x, y, deg, HOW.tilt, cut));
  each("m2", shows.round, (g, x, y, i) => i.slices(g, x, y, deg, HOW.tilt, cut));
}
new IntersectionObserver((e) => { shows.seen = e[0].isIntersecting; }, { rootMargin: "100px" }).observe($("how"));
(function showTick(now) { if (shows.seen && !recording) paintShows(HOLD != null ? HOLD : STILL ? HOW.hold : loopTurn((now - t0) / 1000)); requestAnimationFrame(showTick); })(performance.now());
