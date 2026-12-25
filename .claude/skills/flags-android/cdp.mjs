#!/usr/bin/env node
// Evaluates JavaScript in the app's WebView on the device (skill flags-android), over the DevTools protocol:
// Playwright's connectOverCDP fails on a WebView, so this sends Runtime.evaluate to the page's webSocketDebuggerUrl.
// Debug builds only.
//   node cdp.mjs '<expression>'     awaits a promise, prints the value as JSON
//   node cdp.mjs --list             the WebView's targets
// Env: ANDROID_HOME (~/Android/Sdk), ADB, CDP_PORT (9223), APP (the appId in apps/web/capacitor.config.ts).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const adbPath = process.env.ADB ?? `${process.env.ANDROID_HOME ?? `${homedir()}/Android/Sdk`}/platform-tools/adb`;
const adb = (...args) => execFileSync(adbPath, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const port = process.env.CDP_PORT ?? '9223';
const appId = () => /appId:\s*'([^']+)'/.exec(readFileSync(new URL('../../../apps/web/capacitor.config.ts', import.meta.url), 'utf8'))?.[1];
const app = process.env.APP ?? appId();
const expression = process.argv[2];
if (!expression) {
  console.error("node cdp.mjs '<expression>' | --list");
  process.exit(2);
}

const pid = adb('shell', 'pidof', app).split(/\s+/)[0];
if (!pid) throw new Error(`${app} isn't running`);
adb('forward', `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
try {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  if (expression === '--list') {
    for (const t of targets) console.log(`${t.type}\t${t.url}\t${t.title}`);
  } else {
    const page = targets.find((t) => t.type === 'page' && t.url.startsWith('https://localhost')) ?? targets.find((t) => t.type === 'page');
    if (!page) throw new Error('No page in the WebView');
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new Error(`${page.webSocketDebuggerUrl} refused`)), { once: true });
    });
    const reply = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No answer in 30 s')), 30_000);
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data));
        if (message.id !== 1) return;
        clearTimeout(timer);
        resolve(message);
      });
      socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    socket.close();
    const { result, exceptionDetails } = reply.result ?? {};
    if (reply.error || exceptionDetails) {
      console.error(JSON.stringify(reply.error ?? exceptionDetails.exception?.description ?? exceptionDetails, null, 2));
      process.exitCode = 1;
    } else console.log(JSON.stringify(result.value, null, 2));
  }
} finally {
  adb('forward', '--remove', `tcp:${port}`);
}
