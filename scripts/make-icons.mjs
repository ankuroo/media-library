// Renders the app icons from an inline SVG with the pre-installed Playwright.
// Usage: node scripts/make-icons.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // pre-installed globally
import { writeFileSync } from "node:fs";

const mark = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#EBC39B"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 512})">
    <path d="M150 112h168a56 56 0 0 1 56 56v232H206a56 56 0 0 1-56-56z" fill="#FCFBF9" stroke="#2B2B2B" stroke-width="24" stroke-linejoin="round"/>
    <path d="M150 344a56 56 0 0 1 56-56h168" fill="none" stroke="#2B2B2B" stroke-width="24" stroke-linecap="round"/>
  </g>
</svg>`;

const rounded = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="8" y="8" width="496" height="496" rx="120" fill="#EBC39B" stroke="#2B2B2B" stroke-width="16"/>
  <path d="M150 112h168a56 56 0 0 1 56 56v232H206a56 56 0 0 1-56-56z" fill="#FCFBF9" stroke="#2B2B2B" stroke-width="24" stroke-linejoin="round"/>
  <path d="M150 344a56 56 0 0 1 56-56h168" fill="none" stroke="#2B2B2B" stroke-width="24" stroke-linecap="round"/>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(svg, size, out, transparent) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  writeFileSync(out, await page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } }));
}
await render(rounded, 192, "public/icon-192.png", true);
await render(rounded, 512, "public/icon-512.png", true);
await render(mark(80), 512, "public/icon-maskable-512.png", false);
await render(mark(20), 180, "public/apple-touch-icon.png", false);
await browser.close();
