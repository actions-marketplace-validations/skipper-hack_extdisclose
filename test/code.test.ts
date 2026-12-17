import { describe, expect, it } from 'vitest';
import { scanCode, scanHtml, hostOf } from '../src/code.js';

const run = (src: string, contentScript = false) => scanCode(src, { file: 'x.js', contentScript }).findings;
const details = (src: string, cs = false) => run(src, cs).map((f) => f.detail);

describe('network sinks', () => {
  it('fetch with literal, template and const URLs', () => {
    expect(details(`fetch('https://a.test/x')`)).toEqual(['fetch → a.test']);
    expect(details('const B = "https://b.test"; fetch(`${B}/y`)')).toEqual(['fetch → b.test']);
    expect(details(`fetch('https://c.test/' + id)`)).toEqual(['fetch → c.test']);
    expect(details(`fetch(url)`)).toEqual(['fetch → (dynamic URL)']);
  });
  it('relative fetch is on-device', () => {
    const [f] = run(`fetch('data.json')`);
    expect(f!.offDevice).toBe(false);
  });
  it('XMLHttpRequest, WebSocket, EventSource, sendBeacon, Image src', () => {
    expect(details(`x.open('POST', 'https://a.test')`)).toEqual(['XMLHttpRequest → a.test']);
    expect(details(`new WebSocket('wss://w.test')`)).toEqual(['WebSocket → w.test']);
    expect(details(`new EventSource('https://e.test')`)).toEqual(['EventSource → e.test']);
    expect(details(`navigator.sendBeacon('https://s.test', d)`)).toEqual(['sendBeacon → s.test']);
    expect(details(`new Image().src = 'https://p.test/pixel.gif'`)).toEqual(['src → p.test']);
  });
  it('window.open is not a network sink', () => {
    expect(details(`window.open('https://a.test')`)).toEqual([]);
  });
  it('remote importScripts is remote code', () => {
    const r = scanCode(`importScripts('https://cdn.test/lib.js')`, { file: 'sw.js', contentScript: false });
    expect(r.remoteCode).toHaveLength(1);
    expect(
      scanCode(`importScripts('lib.js')`, { file: 'sw.js', contentScript: false }).remoteCode,
    ).toHaveLength(0);
  });
});

describe('chrome APIs', () => {
  it('maps API namespaces to categories', () => {
    expect(run(`chrome.cookies.getAll({})`)[0]!.categories).toContain('Authentication information');
    expect(run(`browser.history.search({})`)[0]!.categories).toEqual(['Web history']);
    expect(run(`chrome.identity.getProfileUserInfo()`)[0]!.categories).toEqual([
      'Personally identifiable information',
    ]);
    expect(run(`navigator.geolocation.getCurrentPosition(cb)`)[0]!.categories).toEqual(['Location']);
  });
  it('storage.sync is off-device, storage.local is not', () => {
    expect(run(`chrome.storage.sync.set({a:1})`)[0]!.offDevice).toBe(true);
    expect(run(`chrome.storage.local.set({a:1})`)[0]!.offDevice).toBe(false);
  });
  it('harmless APIs produce nothing', () => {
    expect(details(`chrome.runtime.sendMessage({}); chrome.tabs.create({url})`)).toEqual([]);
  });
});

describe('DOM reads', () => {
  it('only count in content scripts', () => {
    expect(details(`document.body.innerText`, true)).toEqual(['document.body.innerText']);
    expect(details(`document.body.innerText`, false)).toEqual([]);
  });
  it('keystroke listeners are high confidence', () => {
    const [f] = run(`document.addEventListener('keydown', h)`, true);
    expect(f!.confidence).toBe('high');
    expect(details(`document.addEventListener('click', h)`, true)).toEqual([]);
  });
  it('password field reads are Authentication information', () => {
    expect(run(`passwordInput.value`, true)[0]!.categories).toEqual(['Authentication information']);
    expect(details(`settings.value`, true)).toEqual([]);
  });
  it('writes are not reads', () => {
    expect(details(`document.body.innerHTML = '<p>x</p>'`, true)).toEqual([]);
  });
  it('document.cookie', () => {
    expect(run(`document.cookie`, true)[0]!.confidence).toBe('high');
  });
});

describe('SDKs', () => {
  it('detects by import, require, global and endpoint', () => {
    expect(details(`import * as Sentry from '@sentry/browser'`)[0]).toMatch(/^Sentry/);
    expect(details(`const m = require('mixpanel-browser')`)[0]).toMatch(/^Mixpanel/);
    expect(details(`gtag('event', 'x')`)[0]).toMatch(/^Google Analytics/);
    expect(details(`const u = "https://api.anthropic.com/v1/messages"`)[0]).toMatch(/^Anthropic/);
    expect(details(`import ExtPay from 'extpay'`)[0]).toMatch(/^ExtensionPay/);
    expect(details(`import { getAuth } from 'firebase/auth'`)[0]).toMatch(/^Firebase Authentication/);
  });
  it('a local variable named like a global is not the SDK', () => {
    expect(details(`function f(hj) { hj.x(); }`)).toEqual([]);
  });
  it('unrelated imports are ignored', () => {
    expect(details(`import x from 'lodash'`)).toEqual([]);
  });
  it('remote script tags in HTML', () => {
    const r = scanHtml(
      '<script src="https://cdn.segment.com/a.js"></script><script src="local.js"></script>',
      'p.html',
    );
    expect(r.findings.map((f) => f.detail)).toEqual(['Segment (script from cdn.segment.com)']);
  });
});

describe('parser', () => {
  it('handles TypeScript and broken code', () => {
    expect(
      scanCode(`const x: string = 'a'; fetch('https://t.test')`, { file: 'a.ts', contentScript: false })
        .findings,
    ).toHaveLength(1);
    // Recoverable errors still scan; unrecoverable ones throw and the scanner lists the file as skipped.
    expect(
      scanCode(`let a = 1; let a = 2; fetch('https://t.test')`, { file: 'b.js', contentScript: false })
        .findings,
    ).toHaveLength(1);
    expect(() => scanCode(`function (`, { file: 'c.js', contentScript: false })).toThrow(/parse error/);
  });
  it('hostOf', () => {
    expect(hostOf('https://A.test:8080/x')).toBe('a.test');
    expect(hostOf('chrome-extension://abc/x')).toBe('');
  });
});

describe('false-positive regressions', () => {
  it('fetch(chrome.runtime.getURL(...)) is local, also through a const', () => {
    expect(run(`fetch(chrome.runtime.getURL('a.css'))`)[0]!.offDevice).toBe(false);
    expect(run(`const u = chrome.runtime.getURL('a.css'); fetch(u)`)[0]!.offDevice).toBe(false);
  });
  it('an uninitialised variable as URL does not crash', () => {
    expect(details(`let u; fetch(u)`)).toEqual(['fetch → (dynamic URL)']);
  });
});
