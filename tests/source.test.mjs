import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

function read(name) {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

function boot(config, fetchImpl) {
  const sandbox = {
    HAIR_COLOR_CONFIG: config,
    fetch: fetchImpl,
    URL,
  };
  runInNewContext(`${read("demo.js")}\n${read("source.js")}`, sandbox);
  return sandbox;
}

const minimal = {
  products: [
    {
      id: "p1",
      name: "6.0 בלונד",
      brand: "Wella",
      category: "צבע",
      notes: "",
    },
  ],
  formulas: [
    {
      id: "f1",
      name: "בלונד בסיס",
      description: "",
      lines: [{ productId: "p1", quantity: 30, unit: "גרם" }],
    },
  ],
  usageLog: [
    {
      id: "u1",
      formulaId: "f1",
      formulaName: "בלונד בסיס",
      clientName: "לקוחה",
      notes: "",
      lines: [{ productId: "p1", productName: "6.0 בלונד", quantity: 25, unit: "גרם" }],
      performedAt: "2026-04-01T10:00:00.000Z",
    },
  ],
};

describe("server connection", () => {
  it("keeps the server address empty until it is configured", () => {
    const sandbox = {};
    runInNewContext(read("config.js"), sandbox);
    assert.equal(sandbox.HAIR_COLOR_CONFIG.serverUrl, "");
    assert.equal(sandbox.HAIR_COLOR_CONFIG.token, "");
    assert.match(read("index.html"), /src="config\.js"/);
    assert.match(read("index.html"), /src="source\.js"/);
    assert.doesNotMatch(read("app.js"), /\bfetch\s*\(/);
  });

  it("uses the local demo and does not call fetch while the address is empty", async () => {
    let called = false;
    const sandbox = boot({ serverUrl: "   ", token: "" }, () => {
      called = true;
      throw new Error("fetch");
    });
    const loaded = await sandbox.loadHairColorState();
    assert.equal(called, false);
    assert.equal(loaded.source, "local");
    assert.equal(loaded.serverUrl, "");
    assert.equal(loaded.data.formulas.length, 6);
    const formula = loaded.data.formulas.find((item) => item.id === "f-warm-blonde");
    const usage = loaded.data.usageLog.find((item) => item.id === "u-dana-0328");
    assert.ok(formula);
    assert.ok(usage);
    assert.equal(formula.lines.find((line) => line.productId === "p-koleston-60").quantity, 30);
    assert.equal(usage.lines.find((line) => line.productId === "p-koleston-60").quantity, 25);
  });

  it("reads state from the configured server and sends a token only when one is set", async () => {
    const calls = [];
    const sandbox = boot({ serverUrl: "https://salon.example/govon/", token: "secret-token" }, (url, options) => {
      calls.push({ url, options });
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    const loaded = await sandbox.loadHairColorState();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://salon.example/govon/api/state");
    assert.equal(calls[0].options.method, "GET");
    assert.equal(calls[0].options.headers.Authorization, "Bearer secret-token");
    assert.equal(loaded.source, "server");
    assert.equal(loaded.serverUrl, "https://salon.example/govon");
    assert.equal(loaded.data.usageLog[0].lines[0].quantity, 25);
    assert.equal(loaded.data.formulas[0].lines[0].quantity, 30);
  });

  it("does not send an authorization header when the token is empty", async () => {
    const calls = [];
    const sandbox = boot({ serverUrl: "http://127.0.0.1:4000", token: "  " }, (url, options) => {
      calls.push({ url, options });
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    await sandbox.loadHairColorState();
    assert.equal(calls[0].url, "http://127.0.0.1:4000/api/state");
    assert.equal(calls[0].options.headers.Authorization, undefined);
  });

  it("reports a failed connection without calling a second address", async () => {
    let called = 0;
    const sandbox = boot({ serverUrl: "https://salon.example", token: "" }, () => {
      called += 1;
      return Promise.reject(new Error("offline"));
    });
    await assert.rejects(sandbox.loadHairColorState(), /לא הצלחתי להתחבר לשרת/);
    assert.equal(called, 1);
  });

  it("rejects a server response that is not the expected state", async () => {
    const sandbox = boot({ serverUrl: "https://salon.example", token: "" }, () =>
      Promise.resolve({ ok: true, status: 200, json: async () => ({ products: [], formulas: [] }) }),
    );
    await assert.rejects(sandbox.loadHairColorState(), /products, formulas ו-usageLog/);
  });

  it("rejects an address that is not http or https before any request", async () => {
    let called = false;
    const sandbox = boot({ serverUrl: "file:///tmp/state.json", token: "" }, () => {
      called = true;
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    await assert.rejects(sandbox.loadHairColorState(), /http או ב-https/);
    assert.equal(called, false);
  });
});