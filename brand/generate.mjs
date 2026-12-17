#!/usr/bin/env node
// Regenerates the raster brand assets in public/ from the SVG/HTML sources in brand/ and public/favicon.svg.
// Uses a locally installed Chrome/Edge (headless) — no npm dependencies.
//
//   node brand/generate.mjs            (set CHROME_PATH if Chrome is not auto-detected)
//
// Outputs: favicon.ico (16/32/48), apple-touch-icon.png (180), icon-192.png, icon-512.png,
//          icon-maskable-512.png, og-image.png (1200×630).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const brand = join(root, 'brand');

const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome/Edge not found — set CHROME_PATH.');

const tmp = mkdtempSync(join(tmpdir(), 'pp-brand-'));
const baseFlags = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${join(tmp, 'profile')}`];

const svgDataUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const tileSvg = readFileSync(join(pub, 'favicon.svg'), 'utf8');
const bleedSvg = readFileSync(join(brand, 'mark-fullbleed.svg'), 'utf8');
const maskableSvg = bleedSvg.replace('scale(.78)', 'scale(.62)');

// [output name, svg source, size]
const icons = [
  ['ico-16', tileSvg, 16],
  ['ico-32', tileSvg, 32],
  ['ico-48', tileSvg, 48],
  ['icon-192.png', tileSvg, 192],
  ['icon-512.png', tileSvg, 512],
  ['apple-touch-icon.png', bleedSvg, 180],
  ['icon-maskable-512.png', maskableSvg, 512],
];

// Rasterise every icon inside one page via <canvas>, then read the PNGs back out of the dumped DOM.
const rasterPage = `<!doctype html><body><pre id="out"></pre><script>
const jobs = ${JSON.stringify(icons.map(([name, svg, size]) => ({ name, src: svgDataUrl(svg), size })))};
(async () => {
  const lines = [];
  for (const j of jobs) {
    const img = new Image();
    img.src = j.src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = j.size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, j.size, j.size);
    lines.push(j.name + ' ' + c.toDataURL('image/png').split(',')[1]);
  }
  document.getElementById('out').textContent = lines.join('\\n');
})();
</script></body>`;
const rasterPath = join(tmp, 'raster.html');
writeFileSync(rasterPath, rasterPage);
const dom = execFileSync(chrome, [...baseFlags, '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(rasterPath).href], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'ignore'],
});
const pre = /<pre id="out">([\s\S]*?)<\/pre>/.exec(dom)?.[1]?.trim();
if (!pre) throw new Error('Rasteriser produced no output.');
const pngs = new Map(pre.split('\n').map((l) => { const [n, b64] = l.split(' '); return [n, Buffer.from(b64, 'base64')]; }));

for (const [name] of icons) {
  if (name.endsWith('.png')) writeFileSync(join(pub, name), pngs.get(name));
}

// favicon.ico — ICO container with embedded PNG frames (supported by every modern browser).
const frames = [16, 32, 48].map((s) => ({ s, data: pngs.get(`ico-${s}`) }));
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach(({ s, data }, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e);
  header.writeUInt8(s, e + 1);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(data.length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += data.length;
});
writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([header, ...frames.map((f) => f.data)]));

// og-image.png — 1200×630 social preview card (waits for web fonts via the virtual-time budget).
execFileSync(chrome, [
  ...baseFlags,
  '--window-size=1200,630',
  '--force-device-scale-factor=1',
  '--virtual-time-budget=10000',
  `--screenshot=${join(pub, 'og-image.png')}`,
  pathToFileURL(join(brand, 'og-image.html')).href,
], { stdio: 'ignore' });

rmSync(tmp, { recursive: true, force: true });
console.log('Brand assets written to public/: favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png, og-image.png');
