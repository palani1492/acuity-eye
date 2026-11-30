// JUDGES.md -> docs/JUDGES.pdf (A4). Run from the repo root: node scripts/build-judges-pdf.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
const css = `body{font:11.5px/1.5 -apple-system,Helvetica,Arial,"Tamil Sangam MN","Kohinoor Devanagari","Noto Sans Tamil",sans-serif;color:#1a1a1a;max-width:100%}
h1{font-size:21px;margin:0 0 6px}h2{font-size:15px;margin:18px 0 6px;break-after:avoid}h3{font-size:13px;break-after:avoid}
img{max-width:100%;height:auto;break-inside:avoid}p:has(> img + img) img{width:24%!important;vertical-align:top}p > img:only-child{width:60%}
pre{background:#f4f4f4;padding:8px;border-radius:4px;white-space:pre-wrap;font-size:10.5px;break-inside:avoid}
code{font-size:10.5px;background:#f4f4f4;padding:0 2px;word-break:break-word}pre code{background:none}
table{border-collapse:collapse;width:100%;font-size:10.5px;table-layout:fixed}tr{break-inside:avoid}
td,th{border:1px solid #ccc;padding:4px 6px;vertical-align:top;text-align:left;overflow-wrap:anywhere}
th{background:#eee}li{margin:2px 0}a{color:#0b5cad;overflow-wrap:anywhere}`;
const body = execFileSync('pandoc', ['JUDGES.md', '-f', 'gfm', '-t', 'html5', '--no-highlight'], { encoding: 'utf8' });
writeFileSync(tmpdir() + '/judges-build.html', `<!doctype html><meta charset=utf-8><base href="file://${process.cwd()}/"><style>${css}</style>${body}`);
const b = await chromium.launch();
const pg = await b.newPage();
await pg.goto('file://' + tmpdir() + '/judges-build.html');
await pg.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => null))));
const over = await pg.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.tagName));
await pg.pdf({ path: 'docs/JUDGES.pdf', format: 'A4', margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' }, printBackground: true });
await b.close();
console.log('overflow:', over.join(',') || 'none', '| KB', Math.round(statSync('docs/JUDGES.pdf').size / 1024));
