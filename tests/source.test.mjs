import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

function read(name) {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

function boot(config, fetchImpl) {
  const sandbox = {
    ARAD_CONFIG: config,
    fetch: fetchImpl,
    URL,
  };
  runInNewContext(`${read("demo.js")}\n${read("source.js")}`, sandbox);
  return sandbox;
}

const minimal = {
  templates: [
    {
      id: "t1",
      title: "פתיחה",
      description: "",
      category: "פיקוד",
      priority: "high",
      estimatedMinutes: 10,
      defaultRole: "קצין",
      steps: ["שלב אחד"],
    },
  ],
  events: [
    {
      id: "e1",
      title: "אירוע",
      description: "",
      eventType: "חירום",
      status: "open",
      severity: "high",
      location: "",
      commander: "",
      actions: [
        {
          id: "a1",
          templateId: "t1",
          title: "פתיחה בזירה",
          description: "נוסח של האירוע",
          category: "פיקוד",
          priority: "high",
          status: "pending",
          assignee: "",
          estimatedMinutes: 10,
          steps: [{ id: "s1", text: "שלב אחד", done: false }],
          notes: "",
        },
      ],
    },
  ],
};

describe("server connection", () => {
  it("keeps the server address empty until it is configured", () => {
    const sandbox = {};
    runInNewContext(read("config.js"), sandbox);
    assert.equal(sandbox.ARAD_CONFIG.serverUrl, "");
    assert.equal(sandbox.ARAD_CONFIG.token, "");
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
    const loaded = await sandbox.loadOpsState();
    assert.equal(called, false);
    assert.equal(loaded.source, "local");
    assert.equal(loaded.serverUrl, "");
    assert.equal(loaded.data.events.length, 3);
    const template = loaded.data.templates.find((item) => item.id === "t03");
    const action = loaded.data.events.find((item) => item.id === "e-fire").actions.find((item) => item.templateId === "t03");
    assert.equal(template.description.includes("רחוב מיתר"), false);
    assert.equal(action.description.includes("רחוב מיתר"), true);
  });

  it("reads state from the configured server and sends a token only when one is set", async () => {
    const calls = [];
    const sandbox = boot({ serverUrl: "https://ops.example/arad/", token: "secret-token" }, (url, options) => {
      calls.push({ url, options });
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    const loaded = await sandbox.loadOpsState();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://ops.example/arad/api/state");
    assert.equal(calls[0].options.method, "GET");
    assert.equal(calls[0].options.headers.Authorization, "Bearer secret-token");
    assert.equal(loaded.source, "server");
    assert.equal(loaded.serverUrl, "https://ops.example/arad");
    assert.equal(loaded.data.events[0].actions[0].description, "נוסח של האירוע");
    assert.equal(loaded.data.templates[0].description, "");
  });

  it("does not send an authorization header when the token is empty", async () => {
    const calls = [];
    const sandbox = boot({ serverUrl: "http://127.0.0.1:4000", token: "  " }, (url, options) => {
      calls.push({ url, options });
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    await sandbox.loadOpsState();
    assert.equal(calls[0].url, "http://127.0.0.1:4000/api/state");
    assert.equal(calls[0].options.headers.Authorization, undefined);
  });

  it("reports a failed connection without calling a second address", async () => {
    let called = 0;
    const sandbox = boot({ serverUrl: "https://ops.example", token: "" }, () => {
      called += 1;
      return Promise.reject(new Error("offline"));
    });
    await assert.rejects(sandbox.loadOpsState(), /לא הצלחתי להתחבר לשרת/);
    assert.equal(called, 1);
  });

  it("rejects a server response that is not the expected state", async () => {
    const sandbox = boot({ serverUrl: "https://ops.example", token: "" }, () =>
      Promise.resolve({ ok: true, status: 200, json: async () => ({ templates: [] }) }),
    );
    await assert.rejects(sandbox.loadOpsState(), /templates ו-events/);
  });

  it("rejects an address that is not http or https before any request", async () => {
    let called = false;
    const sandbox = boot({ serverUrl: "file:///tmp/state.json", token: "" }, () => {
      called = true;
      return Promise.resolve({ ok: true, status: 200, json: async () => minimal });
    });
    await assert.rejects(sandbox.loadOpsState(), /http או ב-https/);
    assert.equal(called, false);
  });
});
