(function (root) {
  const UNITS = new Set(["גרם", "יחידות", 'מ"ל']);
  const STORAGE_KEY = "hairColorState";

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

  function asQuantity(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 100000) {
      fail(`${label} לא תקין`);
    }
    return Math.round(value * 1000) / 1000;
  }

  function asUnit(value, label) {
    if (typeof value !== "string" || !UNITS.has(value)) fail(`${label} לא מוכר`);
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

  function normalizeLine(raw, index, label, ids) {
    if (!raw || typeof raw !== "object") fail(`${label} — שורה ${index + 1} לא תקינה`);
    const productId = asId(raw.productId, `${label} — מוצר בשורה ${index + 1}`);
    unique(ids, productId, `${label} — מוצר כפול בשורה ${index + 1}`);
    return {
      productId,
      productName: asText(raw.productName, `${label} — שם מוצר בשורה ${index + 1}`, 200),
      quantity: asQuantity(raw.quantity, `${label} — כמות בשורה ${index + 1}`),
      unit: asUnit(raw.unit, `${label} — יחידה בשורה ${index + 1}`),
    };
  }

  function normalizeFormulaLine(raw, index, formulaId, ids) {
    if (!raw || typeof raw !== "object") fail(`מתכון ${formulaId} — שורה ${index + 1} לא תקינה`);
    const productId = asId(raw.productId, `מתכון ${formulaId} — מוצר בשורה ${index + 1}`);
    unique(ids, productId, `מתכון ${formulaId} — מוצר כפול בשורה ${index + 1}`);
    return {
      productId,
      quantity: asQuantity(raw.quantity, `מתכון ${formulaId} — כמות בשורה ${index + 1}`),
      unit: asUnit(raw.unit, `מתכון ${formulaId} — יחידה בשורה ${index + 1}`),
    };
  }

  function normalizeProduct(raw, index, ids) {
    if (!raw || typeof raw !== "object") fail(`מוצר ${index + 1} לא תקין`);
    const id = asId(raw.id, "מזהה מוצר");
    unique(ids, id, "מזהה מוצר");
    const name = asText(raw.name, `שם המוצר ${id}`, 200);
    if (!name) fail(`למוצר ${id} חסר שם`);
    const now = new Date(0).toISOString();
    return {
      id,
      name,
      brand: asText(raw.brand, `מותג המוצר ${id}`, 80),
      category: asText(raw.category, `קטגוריית המוצר ${id}`, 80),
      notes: asText(raw.notes, `הערת המוצר ${id}`, 2000),
      createdAt: asIso(raw.createdAt, `מועד יצירת המוצר ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון המוצר ${id}`) || now,
    };
  }

  function normalizeFormula(raw, index, ids) {
    if (!raw || typeof raw !== "object") fail(`מתכון ${index + 1} לא תקין`);
    const id = asId(raw.id, "מזהה מתכון");
    unique(ids, id, "מזהה מתכון");
    const name = asText(raw.name, `שם המתכון ${id}`, 200);
    if (!name) fail(`למתכון ${id} חסר שם`);
    if (!Array.isArray(raw.lines)) fail(`שורות המתכון ${id} לא תקינות`);
    if (raw.lines.length > 40) fail(`למתכון ${id} יש יותר מדי שורות`);
    const lineIds = new Set();
    const now = new Date(0).toISOString();
    return {
      id,
      name,
      description: asText(raw.description, `תיאור המתכון ${id}`, 2000),
      lines: raw.lines.map((line, lineIndex) => normalizeFormulaLine(line, lineIndex, id, lineIds)),
      createdAt: asIso(raw.createdAt, `מועד יצירת המתכון ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון המתכון ${id}`) || now,
    };
  }

  function normalizeUsageEntry(raw, index, ids) {
    if (!raw || typeof raw !== "object") fail(`רשומת שימוש ${index + 1} לא תקינה`);
    const id = asId(raw.id, "מזהה רשומת שימוש");
    unique(ids, id, "מזהה רשומת שימוש");
    const formulaName = asText(raw.formulaName, `שם מתכון ברשומה ${id}`, 200);
    if (!formulaName) fail(`לרשומה ${id} חסר שם מתכון`);
    if (!Array.isArray(raw.lines)) fail(`שורות הרשומה ${id} לא תקינות`);
    const lineIds = new Set();
    const now = new Date(0).toISOString();
    const formulaId = raw.formulaId == null || raw.formulaId === "" ? null : asId(raw.formulaId, "מזהה מתכון מקור");
    return {
      id,
      formulaId,
      formulaName,
      clientName: asText(raw.clientName, `שם לקוחה ברשומה ${id}`, 120),
      notes: asText(raw.notes, `הערת הרשומה ${id}`, 2000),
      lines: raw.lines.map((line, lineIndex) => normalizeLine(line, lineIndex, `רשומה ${id}`, lineIds)),
      performedAt: asIso(raw.performedAt, `מועד ביצוע ברשומה ${id}`) || now,
      createdAt: asIso(raw.createdAt, `מועד יצירת הרשומה ${id}`) || now,
      updatedAt: asIso(raw.updatedAt, `מועד עדכון הרשומה ${id}`) || now,
    };
  }

  function normalizeHairColorState(input) {
    if (!input || typeof input !== "object") fail("הנתונים חייבים להיות אובייקט");
    if (!Array.isArray(input.products) || !Array.isArray(input.formulas) || !Array.isArray(input.usageLog)) {
      fail("התשובה חייבת לכלול מערכי products, formulas ו-usageLog");
    }
    const productIds = new Set();
    const formulaIds = new Set();
    const usageIds = new Set();
    return {
      products: input.products.map((item, index) => normalizeProduct(item, index, productIds)),
      formulas: input.formulas.map((item, index) => normalizeFormula(item, index, formulaIds)),
      usageLog: input.usageLog.map((item, index) => normalizeUsageEntry(item, index, usageIds)),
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

  async function loadHairColorState(env) {
    const scope = env || root;
    const config =
      scope.HAIR_COLOR_CONFIG && typeof scope.HAIR_COLOR_CONFIG === "object" ? scope.HAIR_COLOR_CONFIG : {};
    const serverUrl = typeof config.serverUrl === "string" ? config.serverUrl.trim() : "";
    if (!serverUrl) {
      return { source: "local", serverUrl: "", data: normalizeHairColorState(scope.DEMO) };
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
    return { source: "server", serverUrl: base, data: normalizeHairColorState(body) };
  }

  root.HAIR_COLOR_UNITS = [...UNITS];
  root.HAIR_COLOR_STORAGE_KEY = STORAGE_KEY;
  root.normalizeHairColorState = normalizeHairColorState;
  root.loadHairColorState = loadHairColorState;
})(globalThis);