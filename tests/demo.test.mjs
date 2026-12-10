import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

function read(name) {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

function loadDemo() {
  const sandbox = {};
  runInNewContext(read("demo.js"), sandbox);
  return sandbox.DEMO;
}

describe("local demo", () => {
  it("shows a fixed example where a usage entry snapshot differs from the library formula", () => {
    const demo = loadDemo();
    const formula = demo.formulas.find((item) => item.id === "f-warm-blonde");
    const usage = demo.usageLog.find((item) => item.id === "u-dana-0328");
    assert.ok(formula);
    assert.ok(usage);
    const masterQty = formula.lines.find((line) => line.productId === "p-koleston-60").quantity;
    const loggedQty = usage.lines.find((line) => line.productId === "p-koleston-60").quantity;
    assert.equal(masterQty, 30);
    assert.equal(loggedQty, 25);
    assert.ok(demo.products.length >= 10);
    assert.equal(demo.formulas.length, 6);
    assert.ok(demo.usageLog.length >= 3);
  });

  it("opens from local files and does not call a server from app.js", () => {
    const html = read("index.html");
    const app = read("app.js");
    const css = read("styles.css");
    assert.match(html, /src="demo\.js"/);
    assert.match(html, /src="app\.js"/);
    assert.match(html, /href="styles\.css"/);
    assert.match(html, /גוון/);
    assert.doesNotMatch(`${html}\n${app}\n${css}`, /https?:\/\//);
    assert.doesNotMatch(app, /\bfetch\s*\(|XMLHttpRequest|WebSocket/);
  });
});