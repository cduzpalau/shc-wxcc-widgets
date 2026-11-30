// DOM smoke test: load the built bundle in jsdom (demo mode) and check states, i18n toggle and masking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const bundle = readFileSync(new URL("../dist/shc-burgerbeeld.js", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function mount(attrs = "") {
  const dom = new JSDOM(`<!doctype html><body><shc-burgerbeeld demo ${attrs}></shc-burgerbeeld></body>`,
    { runScripts: "outside-only", pretendToBeVisual: true, url: "http://localhost/" });
  dom.window.console.log = () => {};
  dom.window.eval("window.AGENTX_SERVICE = {};"); // provided by the Agent Desktop; stub for tests
  dom.window.eval(bundle);
  await wait(900);
  return dom.window.document.querySelector("shc-burgerbeeld").shadowRoot;
}

test("verified voice contact: card, masked BSN, zaken, version", async () => {
  const root = await mount();
  const txt = root.textContent;
  assert.match(txt, /Geverifieerd via PIN/);
  assert.match(txt, /\*{5}0019/);
  assert.doesNotMatch(txt, /999990019/);
  assert.match(txt, /Z-2026-0412/);
  assert.match(txt, /Gegenereerd door AI/);
  assert.match(txt, new RegExp(`v${pkg.version.replace(/\./g, "\\.")}`));
});

test("toggle to English", async () => {
  const root = await mount();
  root.querySelector('[data-lang="en"]').click();
  await wait(10);
  assert.match(root.textContent, /Verified via PIN/);
  assert.match(root.textContent, /Cases/);
});

test("unverified chat: no citizen data, page context shown", async () => {
  const root = await mount('selected-interaction="demo-chat-1"');
  const txt = root.textContent;
  assert.match(txt, /Niet geverifieerd/);
  assert.match(txt, /Geef alleen algemene informatie/);
  assert.match(txt, /Bezwaar maken/);
  assert.doesNotMatch(txt, /0019|Zaaknummer/);
});

test("create zaak", async () => {
  const root = await mount();
  root.querySelector('[data-act="new"]').click();
  await wait(10);
  root.querySelector('[data-act="save"]').click();
  await wait(900);
  assert.match(root.textContent, /Z-2026-1000/);
});

test("created with document.createElement (how the Agent Desktop mounts widgets)", async () => {
  const dom = new JSDOM(`<!doctype html><body></body>`, { runScripts: "outside-only", pretendToBeVisual: true, url: "http://localhost/" });
  dom.window.console.log = () => {};
  dom.window.eval("window.AGENTX_SERVICE = {};");
  dom.window.eval(bundle);
  const el = dom.window.document.createElement("shc-burgerbeeld"); // throws if the constructor sets attributes
  assert.equal(el.attributes.length, 0);
  el.setAttribute("demo", "");
  dom.window.document.body.appendChild(el);
  await wait(900);
  assert.match(el.shadowRoot.textContent, /Burgerbeeld/);
  assert.match(el.shadowRoot.textContent, /Geverifieerd via PIN/);
});
