(function (root) {
  const PRIORITIES = new Set(["low", "medium", "high", "critical"]);
  const EVENT_STATUSES = new Set(["open", "in_progress", "completed", "cancelled"]);
  const ACTION_STATUSES = new Set(["pending", "in_progress", "done", "blocked"]);

  function fail(message) {
    throw new Error(message);
  }

  function asText(value, label, max) {
    if (value == null) return "";
    if (typeof value !== "string") fail(`${label} חייב להיות טקסט`);
    const text = value.trim();
    if (text.length > max) fail(`${label} ארוך מדי`);
    return text;
  }

  function asId(value, label) {
    const id = asText(value, label, 80);
    if (!id) fail(`${label} הוא שדה חובה`);
    return id;
  }

  function asEnum(value, allowed, label) {
    if (typeof value !== "string" || !allowed.has(value)) fail(`${label} לא מוכר`);
    return value;
  }

  function asMinutes(value, label) {
    if (value == null || value === "") return null;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 10080) {
      fail(`${label} לא תקין`);
    }
    return value;
  }

  function asIso(value, label) {
    if (value == null || value === "") return null;
    if (typeof value !== "string" || Number.isNaN(Date.parse(value))) fail(`${label} לא תקין`);
    return new Date(value).toISOString();
  }

  function unique(ids, id, label) {
    if (ids.has(id)) fail(`${label} כפול: ${id}`);
    ids.add(id);
  }

  function normalizeTemplate(raw, index, ids) {
    if (!raw || typeof raw !== "object") fail(`משימה ${index + 1} לא תקינה`);
    const id = asId(raw.id, "מזהה משימה");
    unique(ids, id, "מזהה משימה");
    const title = asText(raw.title, `כותרת המשימה ${id}`, 200);
    if (!title) fail(`למשימה ${id} חסרה כותרת`);
    if (!Array.isArray(raw.steps)) fail(`שלבי המשימה ${id} לא תקינים`);
    if (raw.steps.length > 40) fail(`למשימה ${id} יש יותר מדי שלבים`);
    const steps = raw.steps.map((step, stepIndex) => {
      const text = asText(step, `שלב ${stepIndex + 1} במשימה ${id}`, 200);
      if (!text) fail(`שלב ריק במשימה ${id}`);
      return text;
    });
    const now = new Date(0).toISOString();
    return {
      id,
      title,
      description: asText(raw.description, `תיאור המשימה ${id}`, 2000),
      category: asText(raw.category, `קטגוריית המשימה ${id}`, 80),
      priority: asEnum(raw.priority, PRIORITIES, `עדיפות המשימה ${id}`),
      estimatedMinutes: asMinutes(raw.estimatedMinutes, `משך המשימה ${id}`),
      defaultRole: asText(raw.defaultRole, `תפקיד המשימה ${id}`, 80),
      steps,
      createdAt: asIso(raw.createdAt, `מועד יצירת המשימה ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון המשימה ${id}`) || now,
    };
  }

  function normalizeAction(raw, index, ids, eventId) {
    if (!raw || typeof raw !== "object") fail(`פעולה ${index + 1} באירוע ${eventId} לא תקינה`);
    const id = asId(raw.id, "מזהה פעולה");
    unique(ids, id, `מזהה פעולה באירוע ${eventId}`);
    const title = asText(raw.title, `כותרת הפעולה ${id}`, 200);
    if (!title) fail(`לפעולה ${id} חסרה כותרת`);
    if (!Array.isArray(raw.steps)) fail(`שלבי הפעולה ${id} לא תקינים`);
    if (raw.steps.length > 40) fail(`לפעולה ${id} יש יותר מדי שלבים`);
    const stepIds = new Set();
    const steps = raw.steps.map((step, stepIndex) => {
      if (!step || typeof step !== "object") fail(`שלב ${stepIndex + 1} בפעולה ${id} לא תקין`);
      const stepId = asId(step.id, "מזהה שלב");
      unique(stepIds, stepId, `מזהה שלב בפעולה ${id}`);
      const text = asText(step.text, `נוסח השלב ${stepId}`, 200);
      if (!text) fail(`שלב ריק בפעולה ${id}`);
      if (typeof step.done !== "boolean") fail(`מצב השלב ${stepId} לא תקין`);
      return { id: stepId, text, done: step.done };
    });
    const templateId = raw.templateId == null || raw.templateId === "" ? null : asId(raw.templateId, "מזהה משימת המקור");
    const now = new Date(0).toISOString();
    return {
      id,
      templateId,
      title,
      description: asText(raw.description, `תיאור הפעולה ${id}`, 2000),
      category: asText(raw.category, `קטגוריית הפעולה ${id}`, 80),
      priority: asEnum(raw.priority, PRIORITIES, `עדיפות הפעולה ${id}`),
      status: asEnum(raw.status, ACTION_STATUSES, `סטטוס הפעולה ${id}`),
      assignee: asText(raw.assignee, `אחראי הפעולה ${id}`, 80),
      estimatedMinutes: asMinutes(raw.estimatedMinutes, `משך הפעולה ${id}`),
      steps,
      notes: asText(raw.notes, `הערת הפעולה ${id}`, 2000),
      order: Number.isInteger(raw.order) ? raw.order : index,
      createdAt: asIso(raw.createdAt, `מועד יצירת הפעולה ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון הפעולה ${id}`) || now,
      completedAt: asIso(raw.completedAt, `מועד השלמת הפעולה ${id}`),
    };
  }

  function normalizeEvent(raw, index, ids) {
    if (!raw || typeof raw !== "object") fail(`אירוע ${index + 1} לא תקין`);
    const id = asId(raw.id, "מזהה אירוע");
    unique(ids, id, "מזהה אירוע");
    const title = asText(raw.title, `כותרת האירוע ${id}`, 200);
    if (!title) fail(`לאירוע ${id} חסרה כותרת`);
    if (!Array.isArray(raw.actions)) fail(`פעולות האירוע ${id} לא תקינות`);
    const actionIds = new Set();
    const now = new Date(0).toISOString();
    return {
      id,
      title,
      description: asText(raw.description, `תיאור האירוע ${id}`, 2000),
      eventType: asText(raw.eventType, `סוג האירוע ${id}`, 80),
      status: asEnum(raw.status, EVENT_STATUSES, `סטטוס האירוע ${id}`),
      severity: asEnum(raw.severity, PRIORITIES, `חומרת האירוע ${id}`),
      location: asText(raw.location, `מיקום האירוע ${id}`, 200),
      commander: asText(raw.commander, `אחראי האירוע ${id}`, 80),
      startedAt: asIso(raw.startedAt, `מועד תחילת האירוע ${id}`) || now,
      createdAt: asIso(raw.createdAt, `מועד יצירת האירוע ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון האירוע ${id}`) || now,
      actions: raw.actions.map((action, actionIndex) => normalizeAction(action, actionIndex, actionIds, id)),
    };
  }

  function normalizeOpsState(input) {
    if (!input || typeof input !== "object") fail("השרת לא החזיר אובייקט נתונים");
    if (!Array.isArray(input.templates) || !Array.isArray(input.events)) {
      fail("התשובה חייבת לכלול מערכי templates ו-events");
    }
    const templateIds = new Set();
    const eventIds = new Set();
    return {
      templates: input.templates.map((item, index) => normalizeTemplate(item, index, templateIds)),
      events: input.events.map((item, index) => normalizeEvent(item, index, eventIds)),
    };
  }

  function serverBase(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      fail("כתובת השרת בקובץ config.js לא תקינה.");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      fail("כתובת השרת חייבת להתחיל ב-http או ב-https.");
    }
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.origin}${path === "/" ? "" : path}`;
  }

  async function loadOpsState(env) {
    const scope = env || root;
    const config = scope.ARAD_CONFIG && typeof scope.ARAD_CONFIG === "object" ? scope.ARAD_CONFIG : {};
    const serverUrl = typeof config.serverUrl === "string" ? config.serverUrl.trim() : "";
    if (!serverUrl) {
      return { source: "local", serverUrl: "", data: normalizeOpsState(scope.DEMO) };
    }
    const base = serverBase(serverUrl);
    const headers = { Accept: "application/json" };
    const token = typeof config.token === "string" ? config.token.trim() : "";
    if (token) headers.Authorization = `Bearer ${token}`;
    let response;
    try {
      response = await scope.fetch(`${base}/api/state`, { method: "GET", headers, cache: "no-store" });
    } catch {
      fail("לא הצלחתי להתחבר לשרת. בדקו את הכתובת בקובץ config.js.");
    }
    if (!response || !response.ok) {
      fail(`השרת החזיר שגיאה (${response && response.status ? response.status : "ללא קוד"}).`);
    }
    let body;
    try {
      body = await response.json();
    } catch {
      fail("השרת לא החזיר JSON.");
    }
    return { source: "server", serverUrl: base, data: normalizeOpsState(body) };
  }

  root.normalizeOpsState = normalizeOpsState;
  root.loadOpsState = loadOpsState;
})(globalThis);
