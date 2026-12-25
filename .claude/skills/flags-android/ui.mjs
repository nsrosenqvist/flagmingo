#!/usr/bin/env node
// The phone's native views from a uiautomator dump (skill flags-android): find one by its text or content-desc and tap it,
// instead of hard-coding coordinates that move with every version of a screen.
//   node ui.mjs list               every view with a text or content-desc, and its center
//   node ui.mjs find <label>       the first whose text or content-desc contains <label> (case-insensitive); exit 1 if none
//   node ui.mjs tap <label>        find it and `input tap` its center
// Env: ANDROID_HOME (~/Android/Sdk), ADB, ANDROID_SERIAL (adb's own).
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

const adbPath = process.env.ADB ?? `${process.env.ANDROID_HOME ?? `${homedir()}/Android/Sdk`}/platform-tools/adb`;
const adb = (...args) => execFileSync(adbPath, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function views() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/flags-ui.xml');
  const xml = adb('exec-out', 'cat', '/sdcard/flags-ui.xml');
  const attr = (node, name) => node.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
  const unescape = (s) =>
    s
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  return [...xml.matchAll(/<node\b[^>]*>/g)]
    .map(([node]) => {
      const [x1, y1, x2, y2] = (attr(node, 'bounds').match(/\d+/g) ?? []).map(Number);
      return { text: unescape(attr(node, 'text')), desc: unescape(attr(node, 'content-desc')), x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
    })
    .filter((v) => (v.text || v.desc) && Number.isFinite(v.x));
}

function find(label) {
  const wanted = label.toLowerCase();
  const all = views();
  const hit = all.find((v) => v.text.toLowerCase().includes(wanted)) ?? all.find((v) => v.desc.toLowerCase().includes(wanted));
  if (hit) return hit;
  console.error(`No view labelled "${label}". On screen:`);
  for (const v of all) console.error(`  ${v.x},${v.y}  ${v.text || `[${v.desc}]`}`);
  process.exit(1);
}

const [command, ...rest] = process.argv.slice(2);
const label = rest.join(' ');
if (command === 'list') for (const v of views()) console.log(`${v.x},${v.y}\t${v.text}${v.desc ? `\t[${v.desc}]` : ''}`);
else if (command === 'find' && label) {
  const v = find(label);
  console.log(`${v.x} ${v.y}\t${v.text || `[${v.desc}]`}`);
} else if (command === 'tap' && label) {
  const v = find(label);
  adb('shell', 'input', 'tap', String(v.x), String(v.y));
  console.log(`tapped ${v.x},${v.y} ${v.text || `[${v.desc}]`}`);
} else {
  console.error('node ui.mjs list | find <label> | tap <label>');
  process.exit(2);
}
