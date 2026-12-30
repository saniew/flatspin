// node render.mjs icon.svg out.mp4 [--round] [--plate 0.2] [--size 1080] [--colour "#181512"] [--ground "#FFFFFF"] [--seconds 3] [--fps 60]
// Renders one Flatspin loop frame by frame, so no frame is ever dropped. Needs Playwright (with Chromium) and ffmpeg.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const args = process.argv.slice(2), flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [svgPath, out] = args;
if (!svgPath || !out) { console.error('usage: node render.mjs icon.svg out.mp4 [--round] [--plate 0.2] [--size 1080] [--colour "#181512"] [--ground "#FFFFFF"] [--seconds 3] [--fps 60]'); process.exit(1); }
const size = Number(flag('size', 1080)), seconds = Number(flag('seconds', 3)), fps = Number(flag('fps', 60));
const opt = { round: args.includes('--round'), plate: Number(flag('plate', 0.2)), size: Math.round(size * 0.5), scale: 2 };
import { createRequire } from 'node:module';
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { try { ({ chromium } = createRequire(process.cwd() + '/')('playwright')); } catch { try { ({ chromium } = createRequire('/')('playwright')); } catch { console.error('Playwright was not found. Run: npm install playwright && npx playwright install chromium'); process.exit(1); } } }
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
await page.setContent('<body style="margin:0"><canvas id="c" style="display:block"></canvas></body>');
await page.addScriptTag({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), 'flatspin.js') });
await page.evaluate(async ({ svg, opt, size, colour, ground, seconds }) => {
  const c = document.getElementById('c'); c.width = c.height = size * 2; c.style.width = c.style.height = size + 'px';
  const ctx = c.getContext('2d'), icon = await flatspin.load(svg.slice(svg.indexOf('<svg')), opt), ease = (x) => x * x * (3 - 2 * x);
  window.seek = (t) => {
    const deg = 360 * ease(Math.max(0, Math.min(1, (t - 0.18 * seconds) / (0.64 * seconds))));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = ground; ctx.fillRect(0, 0, c.width, c.height); ctx.scale(2, 2);
    icon.draw(ctx, size / 2, (size - icon.height) / 2, deg, colour);
  };
}, { svg: readFileSync(svgPath, 'utf8'), opt, size, colour: flag('colour', '#181512'), ground: flag('ground', '#FFFFFF'), seconds });
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < Math.round(seconds * fps); i++) {
  await page.evaluate((t) => window.seek(t), i / fps);
  const buf = await page.screenshot({ type: 'png' });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close();
console.log('wrote', out);
