let data = null;
let sourceMode = "local";
let canEdit = false;

const UNITS = globalThis.HAIR_COLOR_UNITS || ["גרם", "יחידות", 'מ"ל'];
const STORAGE_KEY = globalThis.HAIR_COLOR_STORAGE_KEY || "hairColorState";

const categoryTone = {
  צבע: "tone-color",
  מפתח: "tone-developer",
  טונר: "tone-toner",
  טיפול: "tone-care",
  תוסף: "tone-addon",
};

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "dataset") {
        for (const [dk, dv] of Object.entries(value)) node.dataset[dk] = String(dv);
      } else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else node.setAttribute(key, String(value));
    }
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(node, child);
    else if (child instanceof Node) node.append(child);
    else node.append(document.createTextNode(String(child)));
  }
}

function newId(prefix) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}`;
}

function formatWhen(iso) {
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function productById(id) {
  return data.products.find((item) => item.id === id);
}

function productLabel(id) {
  const product = productById(id);
  if (!product) return "מוצר לא ידוע";
  return product.brand ? `${product.name} · ${product.brand}` : product.name;
}

function categoryPill(category) {
  const tone = categoryTone[category] || "tone-default";
  return h("span", { class: `pill ${tone}` }, category || "כללי");
}

function intro(kicker, title, text) {
  return h("div", { class: "intro" }, kicker ? h("p", { class: "kicker" }, kicker) : null, h("h1", { class: "display" }, title), text ? h("p", null, text) : null);
}

function readonlyNote() {
  if (canEdit) return null;
  return h("p", { class: "readonly-banner" }, "הנתונים נטענים מהשרת — תצוגה לקריאה בלבד. אין שמירה או עריכה מהמסך.");
}

function linesTable(lines, { snapshot = false } = {}) {
  if (!lines.length) return h("p", { class: "fine" }, "אין שורות ערבוב.");
  return h(
    "table",
    { class: "ingredient-table" },
    h(
      "thead",
      null,
      h("tr", null, h("th", null, "מוצר"), h("th", null, "כמות"), h("th", null, "יחידה")),
    ),
    h(
      "tbody",
      null,
      lines.map((line) => {
        const name = snapshot ? line.productName || productLabel(line.productId) : productLabel(line.productId);
        return h("tr", null, h("td", null, name), h("td", null, String(line.quantity)), h("td", null, line.unit));
      }),
    ),
  );
}

function persist() {
  if (!canEdit || !data) return;
  try {
    const normalized = globalThis.normalizeHairColorState(data);
    data = normalized;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    window.alert(error instanceof Error ? error.message : "שגיאה בשמירה");
  }
}

function snapshotFromFormula(formula) {
  return {
    formulaId: formula.id,
    formulaName: formula.name,
    lines: formula.lines.map((line) => {
      const product = productById(line.productId);
      return {
        productId: line.productId,
        productName: product ? product.name : "",
        quantity: line.quantity,
        unit: line.unit,
      };
    }),
  };
}

function closeModal() {
  const root = document.getElementById("modal-root");
  if (root) root.replaceChildren();
}

function openModal(title, body, actions) {
  const root = document.getElementById("modal-root");
  root.replaceChildren(
    h(
      "div",
      { class: "modal-backdrop", onClick: (event) => event.target === event.currentTarget && closeModal() },
      h(
        "div",
        { class: "modal", role: "dialog", "aria-modal": "true" },
        h("h2", { class: "display" }, title),
        body,
        h("div", { class: "modal-actions" }, ...actions),
      ),
    ),
  );
}

function formField(label, control) {
  return h("div", { class: "form-field" }, h("label", null, label), control);
}

function productForm(product) {
  const isNew = !product;
  const draft = product
    ? { ...product }
    : { id: newId("p"), name: "", brand: "", category: "צבע", notes: "", createdAt: new Date().toISOString() };

  const nameInput = h("input", { type: "text", required: true, value: draft.name, maxlength: 200 });
  const brandInput = h("input", { type: "text", value: draft.brand, maxlength: 80 });
  const categoryInput = h(
    "select",
    null,
    ["צבע", "מפתח", "טונר", "טיפול", "תוסף", "אחר"].map((value) => h("option", { value, selected: draft.category === value ? true : null }, value)),
  );
  const notesInput = h("textarea", null, draft.notes);
  const errorBox = h("p", { class: "form-error", hidden: true });

  const body = h(
    "form",
    {
      id: "product-form",
      onSubmit: (event) => {
        event.preventDefault();
        errorBox.hidden = true;
        const now = new Date().toISOString();
        const next = {
          ...draft,
          name: nameInput.value.trim(),
          brand: brandInput.value.trim(),
          category: categoryInput.value === "אחר" ? "" : categoryInput.value,
          notes: notesInput.value.trim(),
          updatedAt: now,
          createdAt: isNew ? now : draft.createdAt,
        };
        try {
          globalThis.normalizeHairColorState({
            products: [next],
            formulas: [{ id: "x", name: "y", lines: [] }],
            usageLog: [],
          });
        } catch (error) {
          errorBox.hidden = false;
          errorBox.textContent = error instanceof Error ? error.message : "שגיאה";
          return;
        }
        if (isNew) data.products.push(next);
        else {
          const index = data.products.findIndex((item) => item.id === next.id);
          if (index >= 0) data.products[index] = next;
        }
        persist();
        closeModal();
        render();
      },
    },
    formField("שם המוצר", nameInput),
    formField("מותג", brandInput),
    formField("קטגוריה", categoryInput),
    formField("הערות", notesInput),
    errorBox,
  );

  openModal(isNew ? "מוצר חדש" : "עריכת מוצר", body, [
    h("button", { type: "button", class: "button button-ghost", onClick: closeModal }, "ביטול"),
    h("button", { type: "submit", class: "button", form: "product-form" }, "שמירה"),
  ]);
}

function deleteProduct(id) {
  const used = data.formulas.some((formula) => formula.lines.some((line) => line.productId === id));
  if (used) {
    window.alert("לא ניתן למחוק מוצר שמופיע במתכון. הסירו אותו מהמתכונים קודם.");
    return;
  }
  if (!window.confirm("למחוק את המוצר?")) return;
  data.products = data.products.filter((item) => item.id !== id);
  persist();
  render();
}

function lineEditorRows(initialLines, { snapshot = false } = {}) {
  const container = h("div", { class: "line-editor" });
  const rows = [];

  function addRow(line) {
    const productSelect = h(
      "select",
      null,
      h("option", { value: "" }, "בחירת מוצר"),
      data.products.map((product) =>
        h("option", { value: product.id, selected: line?.productId === product.id ? true : null }, productLabel(product.id)),
      ),
    );
    const qtyInput = h("input", { type: "number", min: "0.001", step: "any", value: line?.quantity ?? "" });
    const unitSelect = h(
      "select",
      null,
      UNITS.map((unit) => h("option", { selected: (line?.unit || UNITS[0]) === unit ? true : null }, unit)),
    );
    const removeBtn = h(
      "button",
      {
        type: "button",
        class: "button button-ghost",
        onClick: () => {
          rowEl.remove();
          const idx = rows.indexOf(rowEl);
          if (idx >= 0) rows.splice(idx, 1);
        },
      },
      "הסרה",
    );
    const rowEl = h("div", { class: "line-row" }, productSelect, qtyInput, unitSelect, removeBtn);
    rowEl._fields = { productSelect, qtyInput, unitSelect };
    rows.push(rowEl);
    container.append(rowEl);
  }

  container.append(h("p", { class: "section-label" }, snapshot ? "שורות ערבוב (עותק שנשמר)" : "שורות ערבוב"));
  if (initialLines.length) initialLines.forEach((line) => addRow(line));
  else addRow();
  container.append(
    h(
      "button",
      {
        type: "button",
        class: "button button-ghost",
        style: "margin-top:0.5rem",
        onClick: () => addRow(),
      },
      "הוספת שורה",
    ),
  );

  function readLines() {
    return rows.map((row) => ({
      productId: row._fields.productSelect.value,
      quantity: Number(row._fields.qtyInput.value),
      unit: row._fields.unitSelect.value,
    }));
  }

  return { container, readLines };
}

function formulaForm(formula) {
  const isNew = !formula;
  const draft = formula
    ? { ...formula, lines: formula.lines.map((line) => ({ ...line })) }
    : { id: newId("f"), name: "", description: "", lines: [], createdAt: new Date().toISOString() };
  const nameInput = h("input", { type: "text", required: true, value: draft.name, maxlength: 200 });
  const descInput = h("textarea", null, draft.description);
  const { container: linesBox, readLines } = lineEditorRows(draft.lines);
  const errorBox = h("p", { class: "form-error", hidden: true });

  const body = h(
    "form",
    {
      id: "formula-form",
      onSubmit: (event) => {
        event.preventDefault();
        errorBox.hidden = true;
        const now = new Date().toISOString();
        const next = {
          ...draft,
          name: nameInput.value.trim(),
          description: descInput.value.trim(),
          lines: readLines(),
          updatedAt: now,
          createdAt: isNew ? now : draft.createdAt,
        };
        try {
          const probe = globalThis.normalizeHairColorState({ products: data.products, formulas: [next], usageLog: [] });
          next.lines = probe.formulas[0].lines;
        } catch (error) {
          errorBox.hidden = false;
          errorBox.textContent = error instanceof Error ? error.message : "שגיאה";
          return;
        }
        if (isNew) data.formulas.push(next);
        else {
          const index = data.formulas.findIndex((item) => item.id === next.id);
          if (index >= 0) data.formulas[index] = next;
        }
        persist();
        closeModal();
        render();
      },
    },
    formField("שם המתכון", nameInput),
    formField("תיאור", descInput),
    linesBox,
    errorBox,
  );

  openModal(isNew ? "מתכון חדש" : "עריכת מתכון", body, [
    h("button", { type: "button", class: "button button-ghost", onClick: closeModal }, "ביטול"),
    h("button", { type: "submit", class: "button", form: "formula-form" }, "שמירה"),
  ]);
}

function deleteFormula(id) {
  if (!window.confirm("למחוק את המתכון מהספרייה? רשומות יומן השימוש נשמרות כעותקים.")) return;
  data.formulas = data.formulas.filter((item) => item.id !== id);
  persist();
  render();
}

function usageForm(entry) {
  const isNew = !entry || !data.usageLog.some((item) => item.id === entry.id);
  const draft = entry
    ? { ...entry, lines: entry.lines.map((line) => ({ ...line })) }
    : {
        id: newId("u"),
        formulaId: "",
        formulaName: "",
        clientName: "",
        notes: "",
        lines: [],
        performedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

  const formulaSelect = h(
    "select",
    null,
    h("option", { value: "" }, "בחירת מתכון מהספרייה"),
    data.formulas.map((formula) => h("option", { value: formula.id, selected: draft.formulaId === formula.id ? true : null }, formula.name)),
  );
  const clientInput = h("input", { type: "text", value: draft.clientName, maxlength: 120 });
  const performedInput = h("input", {
    type: "datetime-local",
    value: draft.performedAt.slice(0, 16),
  });
  const notesInput = h("textarea", null, draft.notes);
  const { container: linesBox, readLines } = lineEditorRows(
    draft.lines.length ? draft.lines : [],
    { snapshot: true },
  );
  const errorBox = h("p", { class: "form-error", hidden: true });

  const body = h(
    "form",
    {
      id: "usage-form",
      onSubmit: (event) => {
        event.preventDefault();
        errorBox.hidden = true;
        const now = new Date().toISOString();
        let lines = readLines().map((line) => ({
          ...line,
          productName: productById(line.productId)?.name || line.productName || "",
        }));
        let formulaName = draft.formulaName;
        let formulaId = draft.formulaId || null;
        if (isNew && formulaSelect.value) {
          const formula = data.formulas.find((item) => item.id === formulaSelect.value);
          if (formula) {
            const snap = snapshotFromFormula(formula);
            const hasLines = lines.some((line) => line.productId);
            if (!hasLines) {
              lines = snap.lines;
            }
            formulaName = snap.formulaName;
            formulaId = snap.formulaId;
          }
        }
        const next = {
          ...draft,
          formulaId,
          formulaName: formulaName || nameFromLines(lines),
          clientName: clientInput.value.trim(),
          notes: notesInput.value.trim(),
          lines,
          performedAt: new Date(performedInput.value).toISOString(),
          updatedAt: now,
          createdAt: isNew ? now : draft.createdAt,
        };
        try {
          globalThis.normalizeHairColorState({ products: data.products, formulas: data.formulas, usageLog: [next] });
        } catch (error) {
          errorBox.hidden = false;
          errorBox.textContent = error instanceof Error ? error.message : "שגיאה";
          return;
        }
        if (isNew) data.usageLog.unshift(next);
        else {
          const index = data.usageLog.findIndex((item) => item.id === next.id);
          if (index >= 0) data.usageLog[index] = next;
        }
        persist();
        closeModal();
        render();
      },
    },
    isNew ? formField("מתכון מהספרייה", formulaSelect) : null,
    formField("שם המתכון (כפי שנשמר)", h("input", { type: "text", value: draft.formulaName, readOnly: true })),
    formField("שם לקוחה", clientInput),
    formField("מועד ביצוע", performedInput),
    formField("הערות", notesInput),
    linesBox,
    h("p", { class: "fine" }, "עריכת מתכון בספרייה לא משנה רשומות קיימות ביומן."),
    errorBox,
  );

  openModal(isNew ? "רשומת שימוש חדשה" : "עריכת רשומת שימוש", body, [
    h("button", { type: "button", class: "button button-ghost", onClick: closeModal }, "ביטול"),
    h("button", { type: "submit", class: "button", form: "usage-form" }, "שמירה"),
  ]);
}

function nameFromLines(lines) {
  return lines.length ? "מתכון מותאם" : "ללא שם";
}

function deleteUsage(id) {
  if (!window.confirm("למחוק את הרשומה מיומן השימוש?")) return;
  data.usageLog = data.usageLog.filter((item) => item.id !== id);
  persist();
  render();
}

function stat(label, value) {
  return h("div", { class: "stat" }, h("span", null, label), h("strong", { class: "display" }, String(value)));
}

function dashboardView() {
  const recent = [...data.usageLog].sort((a, b) => b.performedAt.localeCompare(a.performedAt)).slice(0, 5);
  return h(
    "div",
    null,
    readonlyNote(),
    intro(
      "סקירה",
      "לוח בקרה",
      canEdit
        ? "מוצרים, מתכונים ויומן שימוש נשמרים בדפדפן. שינוי מתכון בספרייה לא משנה רשומות ישנות ביומן."
        : "תצוגת נתונים מהשרת.",
    ),
    h(
      "section",
      { class: "stats" },
      stat("מוצרים בקטלוג", data.products.length),
      stat("מתכונים בספרייה", data.formulas.length),
      stat("רשומות ביומן", data.usageLog.length),
      stat("קטגוריות מוצרים", new Set(data.products.map((p) => p.category || "כללי")).size),
    ),
    h(
      "div",
      { class: "split" },
      h(
        "section",
        null,
        h("h2", { class: "section-label" }, "שימושים אחרונים"),
        h(
          "div",
          { class: "stack" },
          recent.length
            ? recent.map((entry) =>
                h(
                  "article",
                  { class: "card" },
                  h(
                    "div",
                    { class: "row" },
                    h("div", null, h("h3", null, entry.formulaName), h("p", { class: "meta" }, `${entry.clientName || "ללא שם לקוחה"} · ${formatWhen(entry.performedAt)}`)),
                    h("span", { class: "pill tone-snapshot" }, "עותק שנשמר"),
                  ),
                  linesTable(entry.lines, { snapshot: true }),
                ),
              )
            : h("p", { class: "fine" }, "עדיין אין רשומות ביומן."),
        ),
      ),
      h(
        "section",
        null,
        h("h2", { class: "section-label" }, "מתכונים פופולריים"),
        h(
          "div",
          { class: "stack-tight" },
          data.formulas.slice(0, 4).map((formula) =>
            h(
              "a",
              { class: "card card-link", href: `#/formulas` },
              h("h3", null, formula.name),
              h("p", { class: "fine" }, `${formula.lines.length} שורות ערבוב`),
            ),
          ),
        ),
        h("a", { class: "library-link", href: "#/products" }, "לקטלוג המוצרים"),
      ),
    ),
  );
}

function productsView() {
  const sorted = [...data.products].sort((a, b) => a.name.localeCompare(b.name, "he"));
  return h(
    "div",
    null,
    readonlyNote(),
    h(
      "div",
      { class: "section-head" },
      intro("קטלוג", "מוצרי צבע וטיפול", "צבעים, מפתחים, טונרים ותוספים שמופיעים במתכונים."),
      canEdit ? h("button", { type: "button", class: "button", onClick: () => productForm() }, "מוצר חדש") : null,
    ),
    h(
      "div",
      { class: "template-grid" },
      sorted.map((product) =>
        h(
          "article",
          { class: "card" },
          h(
            "div",
            { class: "row" },
            h("div", null, h("h3", null, product.name), h("p", { class: "meta" }, product.brand || "ללא מותג")),
            categoryPill(product.category),
          ),
          product.notes ? h("p", { class: "copy" }, product.notes) : null,
          canEdit
            ? h(
                "div",
                { class: "button-group", style: "margin-top:0.75rem" },
                h("button", { type: "button", class: "button button-ghost", onClick: () => productForm(product) }, "עריכה"),
                h("button", { type: "button", class: "button button-danger", onClick: () => deleteProduct(product.id) }, "מחיקה"),
              )
            : null,
        ),
      ),
    ),
  );
}

function formulasView() {
  const sorted = [...data.formulas].sort((a, b) => a.name.localeCompare(b.name, "he"));
  return h(
    "div",
    null,
    readonlyNote(),
    h(
      "div",
      { class: "section-head" },
      intro("ספרייה", "מתכוני ערבוב", "מתכון מלא הוא רשימת מוצרים עם כמות ויחידת מידה."),
      canEdit ? h("button", { type: "button", class: "button", onClick: () => formulaForm() }, "מתכון חדש") : null,
    ),
    h(
      "div",
      { class: "stack" },
      sorted.map((formula) =>
        h(
          "article",
          { class: "card" },
          h("h3", null, formula.name),
          formula.description ? h("p", { class: "copy" }, formula.description) : null,
          linesTable(formula.lines),
          h("p", { class: "fine" }, `עודכן ${formatWhen(formula.updatedAt)}`),
          canEdit
            ? h(
                "div",
                { class: "button-group", style: "margin-top:0.75rem" },
                h("button", { type: "button", class: "button button-ghost", onClick: () => formulaForm(formula) }, "עריכה"),
                h(
                  "button",
                  {
                    type: "button",
                    class: "button button-ghost",
                    onClick: () => {
                      const snap = snapshotFromFormula(formula);
                      usageForm({
                        id: newId("u"),
                        formulaId: snap.formulaId,
                        formulaName: snap.formulaName,
                        clientName: "",
                        notes: "",
                        lines: snap.lines,
                        performedAt: new Date().toISOString(),
                        createdAt: new Date().toISOString(),
                      });
                    },
                  },
                  "תיעוד שימוש",
                ),
                h("button", { type: "button", class: "button button-danger", onClick: () => deleteFormula(formula.id) }, "מחיקה"),
              )
            : null,
        ),
      ),
    ),
  );
}

function usageView() {
  const sorted = [...data.usageLog].sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  return h(
    "div",
    null,
    readonlyNote(),
    h(
      "div",
      { class: "section-head" },
      intro("יומן", "יומן שימוש", "כל רשומה שומרת עותק של המתכון ברגע השמירה."),
      canEdit ? h("button", { type: "button", class: "button", onClick: () => usageForm() }, "רשומה חדשה") : null,
    ),
    h(
      "div",
      { class: "stack" },
      sorted.map((entry) => {
        const master = entry.formulaId ? data.formulas.find((item) => item.id === entry.formulaId) : null;
        const diverged =
          master &&
          JSON.stringify(master.lines) !==
            JSON.stringify(entry.lines.map(({ productId, quantity, unit }) => ({ productId, quantity, unit })));
        return h(
          "article",
          { class: "card" },
          h(
            "div",
            { class: "row" },
            h(
              "div",
              null,
              h("h3", null, entry.formulaName),
              h("p", { class: "meta" }, `${entry.clientName || "ללא שם לקוחה"} · ${formatWhen(entry.performedAt)}`),
            ),
            h("span", { class: "pill tone-snapshot" }, diverged ? "שונה מהספרייה היום" : "עותק שנשמר"),
          ),
          entry.notes ? h("p", { class: "copy" }, entry.notes) : null,
          linesTable(entry.lines, { snapshot: true }),
          canEdit
            ? h(
                "div",
                { class: "button-group", style: "margin-top:0.75rem" },
                h("button", { type: "button", class: "button button-ghost", onClick: () => usageForm(entry) }, "עריכה"),
                h("button", { type: "button", class: "button button-danger", onClick: () => deleteUsage(entry.id) }, "מחיקה"),
              )
            : null,
        );
      }),
    ),
  );
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "");
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "dashboard" };
  if (parts[0] === "products") return { name: "products" };
  if (parts[0] === "formulas") return { name: "formulas" };
  if (parts[0] === "usage") return { name: "usage" };
  return { name: "missing" };
}

function sourceNote() {
  if (sourceMode === "server") return "הנתונים נטענים מהשרת שהוגדר בקובץ config.js. התצוגה לקריאה בלבד.";
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved
    ? "הנתונים נשמרים בדפדפן (localStorage). אפשר לחבר שרת בעתיד דרך config.js."
    : "מוצגת דוגמה ראשונית. שינויים נשמרים בדפדפן לאחר העריכה הראשונה.";
}

function applySourceNote() {
  const note = document.getElementById("source-note");
  if (note) note.textContent = sourceNote();
}

function showLoadError(title, message) {
  document.getElementById("view").replaceChildren(intro(null, title, message));
}

function render() {
  if (!data) return;
  const route = parseRoute();
  const view = document.getElementById("view");
  const navName = route.name === "missing" ? "" : route.name;
  for (const link of document.querySelectorAll("[data-nav]")) {
    link.classList.toggle("is-active", link.dataset.nav === navName);
  }
  const screen =
    route.name === "dashboard"
      ? dashboardView()
      : route.name === "products"
        ? productsView()
        : route.name === "formulas"
          ? formulasView()
          : route.name === "usage"
            ? usageView()
            : intro(null, "העמוד לא נמצא", "אפשר לחזור ללוח הבקרה.");
  view.replaceChildren(screen);
  applySourceNote();
}

function configuredServer() {
  const config = globalThis.HAIR_COLOR_CONFIG;
  if (!config || typeof config.serverUrl !== "string") return "";
  return config.serverUrl.trim();
}

function loadLocalState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      return globalThis.normalizeHairColorState(JSON.parse(stored));
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  return globalThis.normalizeHairColorState(globalThis.DEMO);
}

function start() {
  if (!configuredServer()) {
    try {
      data = loadLocalState();
      sourceMode = "local";
      canEdit = true;
      applySourceNote();
      render();
    } catch (error) {
      showLoadError("הדוגמה לא נטענה", error instanceof Error ? error.message : "הנתונים המקומיים לא תקינים.");
    }
    return;
  }
  if (typeof globalThis.loadHairColorState !== "function") {
    showLoadError("החיבור לא מוכן", "הקובץ source.js חסר או לא נפתח ליד index.html.");
    return;
  }
  canEdit = false;
  document.getElementById("view").replaceChildren(intro("שרת", "מתחבר", "טוען נתונים מהשרת שהוגדר בקובץ config.js."));
  globalThis.loadHairColorState().then(
    (loaded) => {
      data = loaded.data;
      sourceMode = loaded.source;
      applySourceNote();
      render();
    },
    (error) => {
      sourceMode = "server";
      applySourceNote();
      showLoadError("לא הצלחתי לטעון מהשרת", error instanceof Error ? error.message : "שגיאה לא ידועה.");
    },
  );
}

window.addEventListener("hashchange", () => {
  if (data) render();
});
start();