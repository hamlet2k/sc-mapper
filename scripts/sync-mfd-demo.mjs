// Refresh the public geometry snapshot from a local desktop source checkout.
// node --import tsx scripts/sync-mfd-demo.mjs <desktop-root>
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = process.argv[2];
if (!source) throw new Error('Provide the desktop source root');
const read = file => import(pathToFileURL(resolve(source, 'src/panels', file)).href);
const bezel = await read('bezel.ts');
const {themes} = await read('themes.ts');
const models = ['apache','carrier','cougar','ddi','ampcd'];
const layouts = Object.fromEntries(models.map(id => [id, bezel[id].map(c => ({
  input:c.input, x:c.x, y:c.y, w:c.w, h:c.h,
  wire:(c.leader ?? bezel.straightLead(c)).replace(/\d+\.\d+/g, v=>String(+Number(v).toFixed(2))),
  ref:c.reference || c.detent !== undefined || !c.input.startsWith('button') ? c.name : undefined,
  half:c.rocker?.half, detent:c.detent,
}))]));
const snapshot = JSON.stringify({themes,layouts},null,2)
  .replace(/\{\n        "input"[^{}]+\n      \}/g, s=>s.replace(/\n\s*/g,''));
await writeFile(new URL('../src/mfd-demo.json',import.meta.url),snapshot+'\n');
