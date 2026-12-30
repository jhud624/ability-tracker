const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");

function runInPage(context, code, filename) {
  new vm.Script(code, { filename }).runInContext(context);
}

function installClock(context) {
  runInPage(context, `
    const RealDate = Date;
    const nowMs = ${Date.parse("2026-12-20T15:00:00Z")};
    class ClockDate extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [nowMs]));
      }
      static now() { return nowMs; }
    }
    globalThis.Date = ClockDate;
  `, "clock.js");
}

async function waitFor(predicate) {
  let lastError = null;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      if (predicate()) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(lastError ? lastError.message : "timed out waiting for the dashboard");
}

function row(document, title) {
  return [...document.querySelectorAll("#today-list .subtask-row")].find((item) => item.textContent.includes(title));
}

function pageState() {
  return {
    goals: { primary: "Comeback" },
    coach_notes: "",
    streak: { days_without_miss: 1, weeks_without_miss: 1 },
    gear: [],
    planning_periods: [],
    coach_memories: [],
    exercise_glossary: [],
    health: { actual_workouts: [] },
    active_plan: {
      activities: [
        {
          activity_id: "prev",
          date: "2026-12-02",
          title: "Full body",
          type: "strength",
          required_or_optional: "required",
          completion: { completed: true, subtasks: {} },
          subtasks: [
            { subtask_id: "prev-steps", title: "Step-ups — 2 sets of 8 reps per leg, bodyweight or light dumbbells" },
            { subtask_id: "prev-squat", title: "Barbell back squat — 3 sets of 8 reps" },
            { subtask_id: "prev-hammer", title: "Seated hammer curl — 2 sets of 10-12 reps at about 30-35 lb" }
          ],
          exercise_logs: {
            "prev-steps": { exercise_id: "prev-steps", title: "Step-ups", weight_lbs: 70, sets: 2, reps: 10, updated_at: "2026-12-02T12:38:29Z" },
            "prev-squat": { exercise_id: "prev-squat", title: "Back squat", weight_lbs: 135, sets: 3, reps: 8, updated_at: "2026-12-02T12:00:00Z" },
            "prev-hammer": { exercise_id: "prev-hammer", title: "Seated hammer curl", weight_lbs: 35, sets: 3, reps: 15, updated_at: "2026-12-02T12:40:00Z" }
          }
        },
        {
          activity_id: "today",
          date: "2026-12-20",
          title: "Full-Body B",
          type: "strength",
          required_or_optional: "optional",
          completion: { completed: false, subtasks: {} },
          exercise_logs: {
            deadbug: { exercise_id: "deadbug", title: "Dead bug", weight_lbs: 30, sets: 2, reps: 10, updated_at: "2026-12-20T13:30:09Z" },
            hammer: { exercise_id: "hammer", title: "Seated hammer curl", weight_lbs: 35, sets: 3, reps: 15, updated_at: "2026-12-20T13:40:00Z" }
          },
          subtasks: [
            { subtask_id: "squat", title: "Barbell back squat — 3 sets of 8 reps", log_mode: "strength" },
            { subtask_id: "deadbug", title: "Dead bug — 2 between-set bouts of 5 slow reps per side", log_mode: "strength" },
            { subtask_id: "steps", title: "Step-ups — 2 sets of 8 reps per leg, bodyweight, low box", log_mode: "strength" },
            { subtask_id: "hammer", title: "Seated hammer curl — 2 sets of 10-12 reps at about 30-35 lb", log_mode: "strength" },
            { subtask_id: "curl", title: "Seated biceps curl — 2 sets of 10 reps at about 65 lb", log_mode: "strength" },
            { subtask_id: "lateral", title: "Lateral raise — 2 sets of 12 reps", log_mode: "strength" },
            { subtask_id: "trap3", title: "Trap-3 raise — 2 between-set bouts of 8-10 light reps per side", log_mode: "strength" },
            { subtask_id: "row", title: "T-bar row (rack landmine) or chest-supported dumbbell row — 2 sets of 8-10 reps", log_mode: "strength" },
            { subtask_id: "dips", title: "Bench dips — 2 sets of 8 bodyweight reps", log_mode: "strength" },
            { subtask_id: "plank", title: "Plank hold", log_mode: "timed" }
          ]
        }
      ]
    }
  };
}

async function loadDashboard(state, calls = []) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const dom = new JSDOM(html, { url: "http://127.0.0.1:4173/", pretendToBeVisual: true, runScripts: "outside-only" });
  const { window } = dom;
  installClock(dom.getInternalVMContext());
  window.fetch = async (input, options = {}) => {
    const url = String(input?.url || input);
    const method = String(options.method || "GET").toUpperCase();
    const body = options.body ? String(options.body) : "";
    calls.push({ url, method, body });
    const respond = (status, payload) => ({ status, ok: status >= 200 && status < 300, json: async () => payload });
    if (url.includes("/api/session")) return respond(200, { authenticated: true });
    if (url.includes("/api/state")) return respond(200, state);
    if (url.includes("/api/coach-summary")) return respond(200, { summary_text: "Synthetic summary" });
    if (method === "POST" && url.includes("/exercise-log")) {
      const payload = JSON.parse(body);
      const activity = state.active_plan.activities.find((item) => item.activity_id === "today");
      activity.exercise_logs = { ...(activity.exercise_logs || {}), [payload.exercise_id]: payload };
      return respond(200, state);
    }
    if (method === "PATCH" && url.includes("/api/activities/")) {
      const payload = JSON.parse(body);
      const activity = state.active_plan.activities.find((item) => item.activity_id === "today");
      activity.completion = {
        ...(activity.completion || { completed: false }),
        subtasks: { ...(activity.completion?.subtasks || {}) }
      };
      if (payload.subtask_id) activity.completion.subtasks[payload.subtask_id] = Boolean(payload.completed);
      return respond(200, state);
    }
    return respond(500, { error: "synthetic test does not save this write" });
  };
  for (const file of ["activity-summary.js", "today-list.js", "exercise-guidance.js", "movement-guides.js", "app.js"]) {
    runInPage(dom.getInternalVMContext(), fs.readFileSync(path.join(root, file), "utf8"), file);
  }
  await waitFor(() => window.document.querySelector("#today-list h3")?.textContent === "Full-Body B");
  return dom;
}

test("focusing a prefilled numeric workout cell selects the whole value, including after mouseup", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = pageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document, window } = dom.window;
    const squat = row(document, "Barbell back squat");
    const reps = squat.querySelector("input[name='reps']");
    assert.equal(reps.value, "8");
    assert.equal(reps.type, "text");
    assert.equal(reps.inputMode, "numeric");

    reps.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    reps.focus();
    assert.equal(document.activeElement, reps);
    assert.equal(reps.selectionStart, 0);
    assert.equal(reps.selectionEnd, 1);

    reps.setSelectionRange(1, 1);
    reps.dispatchEvent(new window.MouseEvent("mouseup", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 90));
    assert.equal(reps.selectionStart, 0);
    assert.equal(reps.selectionEnd, 1);

    const weight = squat.querySelector("input[name='weight_lbs']");
    weight.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    weight.focus();
    assert.equal(weight.selectionStart, 0);
    assert.equal(weight.selectionEnd, String(weight.value).length);

    const time = row(document, "Plank hold").querySelector("input[name='duration_value']");
    time.value = "30";
    time.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    time.focus();
    assert.equal(time.selectionStart, 0);
    assert.equal(time.selectionEnd, 2);

    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(calls.some((call) => call.method === "POST" && call.url.includes("/exercise-log")), false);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("sided exercises label reps per side and keep last-session prefill", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const state = pageState();
  const dom = await loadDashboard(state);

  try {
    const { document } = dom.window;
    const squat = row(document, "Barbell back squat");
    assert.equal(squat.querySelector(".field-reps").childNodes[0].textContent, "reps");
    assert.equal(squat.querySelector("input[name='reps']").getAttribute("aria-label"), "Reps per set for Barbell back squat");

    const deadBug = row(document, "Dead bug");
    assert.equal(deadBug.querySelector(".field-reps").childNodes[0].textContent, "reps / side");
    assert.match(deadBug.querySelector("input[name='reps']").getAttribute("aria-label"), /Reps per side/);
    assert.equal(deadBug.querySelector("input[name='reps']").value, "10");
    assert.equal(deadBug.querySelector("input[name='reps']").placeholder, "5");
    assert.match(deadBug.querySelector(".exercise-total").title, /reps per side/);

    const steps = row(document, "Step-ups");
    assert.equal(steps.querySelector(".field-reps").childNodes[0].textContent, "reps / leg");
    assert.match(steps.querySelector("input[name='reps']").getAttribute("aria-label"), /Reps per leg/);
    assert.equal(steps.querySelector("input[name='weight_lbs']").value, "70");
    assert.equal(steps.querySelector("input[name='sets']").value, "2");
    assert.equal(steps.querySelector("input[name='reps']").value, "10");
    assert.equal(steps.querySelector("input[name='weight_lbs']").classList.contains("is-prefill"), true);
    assert.equal(steps.querySelector("input[name='reps']").placeholder, "8");
    assert.match(steps.querySelector(".exercise-total").textContent, /1,400 lb/);
    assert.equal(steps.querySelector(".suggestion-use").hidden, false);

    const hammer = row(document, "Seated hammer curl");
    assert.equal(hammer.querySelector(".field-reps").childNodes[0].textContent, "reps / arm");
    assert.match(hammer.querySelector("input[name='reps']").getAttribute("aria-label"), /Reps per arm/);
    assert.equal(hammer.querySelector("input[name='reps']").placeholder, "10-12");
    assert.match(hammer.querySelector(".exercise-total").title, /reps per arm/);
    assert.match(hammer.querySelector(".exercise-last").textContent, /15 reps\/arm/);

    const biceps = row(document, "Seated biceps curl");
    assert.equal(biceps.querySelector(".field-reps").childNodes[0].textContent, "reps / arm");
    assert.equal(biceps.querySelector("input[name='reps']").placeholder, "10");

    const lateral = row(document, "Lateral raise");
    assert.equal(lateral.querySelector(".field-reps").childNodes[0].textContent, "reps / arm");

    const trap3 = row(document, "Trap-3 raise");
    assert.equal(trap3.querySelector(".field-reps").childNodes[0].textContent, "reps / side");

    const tbar = row(document, "T-bar row");
    assert.equal(tbar.querySelector(".field-reps").childNodes[0].textContent, "reps");

    const dips = row(document, "Bench dips");
    assert.equal(dips.querySelector(".field-reps").childNodes[0].textContent, "reps");

    assert.match(document.querySelector("#today-list .exercise-log-hint").textContent, /reps per side/);
    await waitFor(() => row(document, "Dead bug").querySelector("input[type='checkbox']").checked === true);
    assert.equal(row(document, "Step-ups").querySelector("input[type='checkbox']").checked, false);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

function fillField(window, input, value) {
  input.value = value;
  input.dispatchEvent(new window.InputEvent("input", { bubbles: true, data: String(value), inputType: "insertText" }));
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
}

test("filling total lb, sets, and reps marks the exercise complete, including 0 lb", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = pageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document, window } = dom.window;
    const squat = row(document, "Barbell back squat");
    assert.equal(squat.querySelector("input[type='checkbox']").checked, false);
    assert.equal(squat.querySelector(".suggestion-use").hidden, false);

    fillField(window, squat.querySelector("input[name='weight_lbs']"), "0");
    fillField(window, squat.querySelector("input[name='sets']"), "2");
    fillField(window, squat.querySelector("input[name='reps']"), "8");
    await waitFor(() => squat.querySelector("input[type='checkbox']").checked === true);
    await waitFor(() => calls.some((call) => call.method === "PATCH" && call.url.includes("/api/activities/") && JSON.parse(call.body).completed === true));
    assert.equal(state.active_plan.activities.find((item) => item.activity_id === "today").completion.subtasks.squat, true);

    const checkbox = squat.querySelector("input[type='checkbox']");
    checkbox.checked = false;
    checkbox.dispatchEvent(new window.Event("change", { bubbles: true }));
    await waitFor(() => state.active_plan.activities.find((item) => item.activity_id === "today").completion.subtasks.squat === false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(row(document, "Barbell back squat").querySelector("input[type='checkbox']").checked, false);

    fillField(window, row(document, "Barbell back squat").querySelector("input[name='reps']"), "9");
    await waitFor(() => row(document, "Barbell back squat").querySelector("input[type='checkbox']").checked === true);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

function bodyweightPageState() {
  return {
    goals: { primary: "Comeback" },
    coach_notes: "",
    streak: { days_without_miss: 1, weeks_without_miss: 1 },
    gear: [],
    planning_periods: [],
    coach_memories: [],
    exercise_glossary: [],
    health: { actual_workouts: [] },
    active_plan: {
      activities: [
        {
          activity_id: "prev",
          date: "2026-12-02",
          title: "Full body",
          type: "strength",
          required_or_optional: "required",
          completion: { completed: true, subtasks: {} },
          subtasks: [
            { subtask_id: "prev-tib", title: "Tibialis raise — 3 between-set bouts of 15-20 reps" },
            { subtask_id: "prev-pull", title: "Pull-ups — 2-3 sets of 10-12 reps, bodyweight, stop 2-3 reps short" },
            { subtask_id: "prev-squat", title: "Barbell back squat — 3 sets of 8 reps" }
          ],
          exercise_logs: {
            "prev-tib": { exercise_id: "prev-tib", title: "Tibialis raise", weight_lbs: 0, sets: 2, reps: 20, updated_at: "2026-12-02T12:00:00Z" },
            "prev-pull": { exercise_id: "prev-pull", title: "Pull-ups", weight_lbs: null, sets: 3, reps: 15, updated_at: "2026-12-02T12:10:00Z" },
            "prev-squat": { exercise_id: "prev-squat", title: "Back squat", weight_lbs: 135, sets: 3, reps: 8, updated_at: "2026-12-02T12:20:00Z" }
          }
        },
        {
          activity_id: "today",
          date: "2026-12-20",
          title: "Full-Body B",
          type: "strength",
          required_or_optional: "optional",
          completion: { completed: false, subtasks: {} },
          exercise_logs: {},
          subtasks: [
            { subtask_id: "tib", title: "Tibialis raise — 3 between-set bouts of 15-20 reps", log_mode: "strength" },
            { subtask_id: "pull", title: "Pull-ups — 2-3 sets of 10-12 reps, bodyweight, stop 2-3 reps short", log_mode: "strength" },
            { subtask_id: "squat", title: "Barbell back squat — 3 sets of 8 reps", log_mode: "strength" },
            { subtask_id: "backext", title: "Back extension — 2 sets of 12 reps", log_mode: "strength" }
          ]
        }
      ]
    }
  };
}

test("tapping Use on a 0 lb bodyweight suggestion logs 0 lb and marks the exercise done", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = bodyweightPageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const tib = row(document, "Tibialis raise");
    assert.equal(tib.querySelector("input[name='weight_lbs']").value, "0");
    assert.equal(tib.querySelector("input[name='sets']").value, "2");
    assert.equal(tib.querySelector("input[name='reps']").value, "20");
    assert.equal(tib.querySelector("input[name='weight_lbs']").classList.contains("is-prefill"), true);
    assert.equal(tib.querySelector(".suggestion-use").hidden, false);
    assert.equal(tib.querySelector("input[type='checkbox']").checked, false);

    tib.querySelector(".suggestion-use").click();
    await waitFor(() => tib.querySelector("input[type='checkbox']").checked === true);
    await waitFor(() => calls.some((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "tib"));
    const saved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "tib").body);
    assert.equal(String(saved.weight_lbs), "0");
    assert.equal(String(saved.sets), "2");
    assert.equal(String(saved.reps), "20");
    await waitFor(() => state.active_plan.activities.find((item) => item.activity_id === "today").completion.subtasks.tib === true);
    assert.equal(row(document, "Tibialis raise").querySelector(".suggestion-use").hidden, true);

    const pull = row(document, "Pull-ups");
    assert.equal(pull.querySelector("input[name='weight_lbs']").value, "0");
    assert.equal(pull.querySelector("input[type='checkbox']").checked, false);
    pull.querySelector(".suggestion-use").click();
    await waitFor(() => row(document, "Pull-ups").querySelector("input[type='checkbox']").checked === true);
    const pullSaved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "pull").body);
    assert.equal(String(pullSaved.weight_lbs), "0");
    assert.equal(String(pullSaved.sets), "3");
    assert.equal(String(pullSaved.reps), "15");
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("tapping Use on a weighted suggestion still marks the exercise done", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = bodyweightPageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const squat = row(document, "Barbell back squat");
    assert.equal(squat.querySelector("input[name='weight_lbs']").value, "135");
    assert.equal(squat.querySelector(".suggestion-use").hidden, false);
    assert.equal(squat.querySelector("input[type='checkbox']").checked, false);
    squat.querySelector(".suggestion-use").click();
    await waitFor(() => squat.querySelector("input[type='checkbox']").checked === true);
    const saved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "squat").body);
    assert.equal(String(saved.weight_lbs), "135");
    assert.equal(String(saved.sets), "3");
    assert.equal(String(saved.reps), "8");
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("manual bodyweight sets and reps auto-complete, while weighted work still needs total lb", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = bodyweightPageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document, window } = dom.window;
    const backExt = row(document, "Back extension");
    assert.equal(backExt.querySelector(".suggestion-use").hidden, true);
    fillField(window, backExt.querySelector("input[name='sets']"), "2");
    fillField(window, backExt.querySelector("input[name='reps']"), "12");
    await waitFor(() => backExt.querySelector("input[type='checkbox']").checked === true);
    await waitFor(() => calls.some((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "backext" && String(JSON.parse(call.body).weight_lbs) === "0"));
    assert.equal(backExt.querySelector("input[name='weight_lbs']").value, "0");

    const squat = row(document, "Barbell back squat");
    fillField(window, squat.querySelector("input[name='weight_lbs']"), "");
    fillField(window, squat.querySelector("input[name='sets']"), "3");
    fillField(window, squat.querySelector("input[name='reps']"), "8");
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(row(document, "Barbell back squat").querySelector("input[type='checkbox']").checked, false);
    fillField(window, row(document, "Barbell back squat").querySelector("input[name='weight_lbs']"), "135");
    await waitFor(() => row(document, "Barbell back squat").querySelector("input[type='checkbox']").checked === true);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("ghosted 0 lb bodyweight suggestions do not auto-complete on load", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = bodyweightPageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const tib = row(document, "Tibialis raise");
    assert.equal(tib.querySelector("input[name='weight_lbs']").value, "0");
    assert.equal(tib.querySelector(".suggestion-use").hidden, false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(tib.querySelector("input[type='checkbox']").checked, false);
    assert.equal(row(document, "Pull-ups").querySelector("input[type='checkbox']").checked, false);
    assert.equal(calls.some((call) => call.method === "PATCH" && ["tib", "pull"].includes(JSON.parse(call.body || "{}").subtask_id)), false);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("ghosted last-session suggestions do not auto-complete the exercise", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = pageState();
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const steps = row(document, "Step-ups");
    assert.equal(steps.querySelector("input[name='weight_lbs']").value, "70");
    assert.equal(steps.querySelector(".suggestion-use").hidden, false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(steps.querySelector("input[type='checkbox']").checked, false);
    assert.equal(calls.some((call) => call.method === "PATCH" && JSON.parse(call.body || "{}").subtask_id === "steps"), false);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("Today groups each logging mode in one field strip and keeps the Week picker", async (t) => {
  const state = structuredClone(require("./fixtures/today-cards.json"));
  const dom = await loadDashboard(state);
  t.after(() => dom.window.close());
  const { document } = dom.window;
  for (const [id, names] of Object.entries({
    curl: ["weight_lbs", "sets", "reps"],
    tib: ["weight_lbs", "sets", "reps"],
    plank: ["duration_value", "duration_unit", "sets"],
    hold: ["duration_value", "duration_unit", "weight_lbs", "sets"]
  })) {
    const card = document.querySelector(`#today-list [data-exercise-id="${id}"]`);
    const fields = card.querySelector(".exercise-fields");
    assert.deepEqual([...fields.querySelectorAll("input, select")].map(field => field.name), names);
    assert.equal(fields.querySelector(".suggestion-use").hidden, false);
    assert.ok(card.querySelector(".exercise-check input[type=checkbox]").labels.length);
    assert.equal(card.querySelector(".exercise-name").textContent, card.elements.title.value);
    assert.ok(card.querySelector(".exercise-target").textContent);
    assert.ok(card.querySelector(".exercise-log-meta .exercise-last"));
    assert.ok(card.querySelector(".exercise-log-meta [role=status]"));
    assert.ok(document.querySelector(`#week-grid [data-exercise-id="${id}"] .exercise-fields select[name=title]`));
  }

  const hold = row(document, "Suitcase hold");
  assert.equal(hold.querySelector(".exercise-last").textContent, "Last time · not logged yet");
  assert.doesNotMatch(hold.querySelector(".exercise-target").textContent, /slow march/);
  const opener = hold.querySelector(".lib-link");
  let scroll = 628;
  Object.defineProperty(dom.window, "scrollY", { get: () => scroll });
  dom.window.scrollTo = (x, y) => { scroll = y; };
  opener.click();
  assert.ok(document.querySelector("#movement-sheet .movement-guide-svg"));
  assert.ok(document.querySelector(".movement-prescription").textContent.includes(state.active_plan.activities[1].subtasks[3].title));
  scroll = 0;
  document.querySelector("#movement-sheet-close").click();
  assert.equal(scroll, 628);
  assert.equal(document.activeElement, opener);
});

test("sided times follow the unit and a failed loaded hold keeps its draft until saved", async (t) => {
  const state = structuredClone(require("./fixtures/today-cards.json"));
  const dom = await loadDashboard(state);
  t.after(() => dom.window.close());
  const { window } = dom;
  const { document } = window;
  const hold = row(document, "Suitcase hold");
  assert.equal(row(document, "Side plank").querySelector(".duration-field").textContent, "sec / side");
  assert.equal(hold.querySelector(".duration-field").textContent, "sec / side");
  assert.match(hold.elements.sets.getAttribute("aria-label"), /Rounds/);
  assert.equal(hold.elements.duration_value.value, "30");
  assert.equal(hold.querySelector(".suggestion-use").hidden, false);
  hold.querySelector(".suggestion-use").click();
  await waitFor(() => row(document, "Suitcase hold").querySelector("[type=checkbox]").checked === true);

  const accepted = row(document, "Suitcase hold");
  accepted.querySelector("[type=checkbox]").checked = false;
  accepted.querySelector("[type=checkbox]").dispatchEvent(new window.Event("change", { bubbles: true }));
  await waitFor(() => state.active_plan.activities[1].completion.subtasks.hold === false);

  const liveHold = row(document, "Suitcase hold");
  const time = liveHold.elements.duration_value;
  const unit = liveHold.elements.duration_unit;
  const weight = liveHold.elements.weight_lbs;
  const rounds = liveHold.elements.sets;
  const fetch = window.fetch;
  window.fetch = async () => ({ ok: false, status: 500, json: async () => ({ error: "Offline" }) });
  fillField(window, unit, "min");
  assert.equal(liveHold.querySelector(".duration-field").textContent, "min / side");
  assert.match(time.getAttribute("aria-label"), /per side in minutes/);
  fillField(window, time, "0.5");
  fillField(window, rounds, "12");
  rounds.focus();
  assert.deepEqual([rounds.selectionStart, rounds.selectionEnd], [0, 2]);
  await waitFor(() => liveHold.querySelector(".autosave-status.is-error")?.textContent === "Not saved");
  const key = "coach_loop_exercise_log_draft:today:hold";
  assert.equal(JSON.parse(window.localStorage.getItem(key)).duration_seconds, "30");
  window.fetch = fetch;
  fillField(window, rounds, "3");
  await waitFor(() => row(document, "Suitcase hold").querySelector(".autosave-status")?.textContent === "Saved");
  fillField(window, row(document, "Suitcase hold").elements.sets, "2");
  await waitFor(() => String(state.active_plan.activities[1].exercise_logs.hold.sets) === "2");
  await waitFor(() => state.active_plan.activities[1].completion.subtasks.hold);
  assert.equal(row(document, "Suitcase hold").querySelector("[type=checkbox]").checked, true);
  assert.equal(window.localStorage.getItem(key), null);
  assert.equal(state.active_plan.activities[1].exercise_logs.hold.duration_seconds, "30");
});

function timedUseState({ previousLogs = {}, todayTitle = "Full-Body B" } = {}) {
  return {
    goals: { primary: "Comeback" },
    coach_notes: "",
    streak: { days_without_miss: 1, weeks_without_miss: 1 },
    gear: [],
    planning_periods: [],
    coach_memories: [],
    exercise_glossary: [],
    health: { actual_workouts: [] },
    active_plan: {
      activities: [
        {
          activity_id: "prev",
          date: "2026-12-17",
          title: "Full body",
          type: "strength",
          required_or_optional: "required",
          completion: { completed: true, subtasks: {} },
          subtasks: [
            { subtask_id: "prev-side", title: "Side plank — 2 x 15-20 sec per side", log_mode: "timed" },
            { subtask_id: "prev-plank", title: "Plank hold — 2 x 30 sec", log_mode: "timed" },
            { subtask_id: "prev-wall", title: "Wall sit — 2 minutes", log_mode: "timed" },
            { subtask_id: "prev-crunch", title: "Cable crunch (kneeling) — 2-3 sets of 12 reps", log_mode: "strength" },
            { subtask_id: "prev-dips", title: "Bench dips — 2 sets of 8 bodyweight reps", log_mode: "strength" }
          ],
          exercise_logs: previousLogs
        },
        {
          activity_id: "today",
          date: "2026-12-20",
          title: todayTitle,
          type: "strength",
          required_or_optional: "required",
          completion: { completed: false, subtasks: {} },
          exercise_logs: {},
          subtasks: [
            { subtask_id: "side", title: "Side plank — 2 x 15-20 sec per side", log_mode: "timed" },
            { subtask_id: "plank", title: "Plank hold — 2 x 30 sec", log_mode: "timed" },
            { subtask_id: "wall", title: "Wall sit — 2 minutes", log_mode: "timed" },
            { subtask_id: "crunch", title: "Cable crunch (kneeling) — 2-3 sets of 12 reps", log_mode: "strength" },
            { subtask_id: "dips", title: "Bench dips — 2 sets of 8 bodyweight reps", log_mode: "strength" },
            { subtask_id: "cool", title: "Cool-down: supine hamstring stretch — 30 seconds per side" }
          ]
        }
      ]
    }
  };
}

test("timed Use fills last duration when it exists, including per side and minutes", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = timedUseState({
    previousLogs: {
      "prev-side": { exercise_id: "prev-side", title: "Side plank", duration_seconds: 20, sets: 2, updated_at: "2026-12-17T18:00:00Z" },
      "prev-plank": { exercise_id: "prev-plank", title: "Plank hold", duration_seconds: 30, sets: 2, updated_at: "2026-12-17T18:05:00Z" },
      "prev-wall": { exercise_id: "prev-wall", title: "Wall sit", duration_seconds: 120, sets: 1, updated_at: "2026-12-17T18:10:00Z" },
      "prev-crunch": { exercise_id: "prev-crunch", title: "Cable crunch (kneeling)", weight_lbs: 90, sets: 2, reps: 10, updated_at: "2026-12-17T18:15:00Z" },
      "prev-dips": { exercise_id: "prev-dips", title: "Bench dips", weight_lbs: 0, sets: 2, reps: 8, updated_at: "2026-12-17T18:20:00Z" }
    }
  });
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const side = row(document, "Side plank");
    assert.equal(side.elements.duration_value.value, "20");
    assert.equal(side.elements.duration_unit.value, "sec");
    assert.equal(side.elements.sets.value, "2");
    assert.equal(side.elements.duration_value.classList.contains("is-prefill"), true);
    assert.equal(side.elements.sets.classList.contains("is-prefill"), true);
    assert.equal(side.querySelector(".duration-field").textContent, "sec / side");
    assert.equal(side.querySelector(".suggestion-use").hidden, false);
    assert.equal(side.querySelector("input[type='checkbox']").checked, false);
    assert.equal(side.querySelector(".exercise-last").textContent, "Last time · not logged yet");

    const plank = row(document, "Plank hold");
    assert.equal(plank.elements.duration_value.value, "30");
    assert.equal(plank.elements.sets.value, "2");
    assert.equal(plank.querySelector(".duration-field").textContent, "time");
    assert.equal(plank.querySelector(".suggestion-use").hidden, false);

    const wall = row(document, "Wall sit");
    assert.equal(wall.elements.duration_value.value, "2");
    assert.equal(wall.elements.duration_unit.value, "min");
    assert.equal(wall.elements.sets.value, "1");
    assert.equal(wall.querySelector(".suggestion-use").hidden, false);

    const crunch = row(document, "Cable crunch");
    assert.equal(crunch.elements.weight_lbs.value, "90");
    assert.equal(crunch.querySelector(".suggestion-use").hidden, false);
    const dips = row(document, "Bench dips");
    assert.equal(dips.elements.weight_lbs.value, "0");
    assert.equal(dips.querySelector(".suggestion-use").hidden, false);
    assert.equal(row(document, "Cool-down: supine hamstring stretch").querySelector("input[name='duration_value']"), null);

    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(calls.some((call) => call.method === "POST" && call.url.includes("/exercise-log")), false);
    assert.equal(side.querySelector("input[type='checkbox']").checked, false);

    side.querySelector(".suggestion-use").click();
    await waitFor(() => row(document, "Side plank").querySelector("input[type='checkbox']").checked === true);
    const saved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "side").body);
    assert.equal(String(saved.duration_seconds), "20");
    assert.equal(String(saved.sets), "2");
    await waitFor(() => /20 sec\/side/.test(row(document, "Side plank").querySelector(".exercise-last").textContent));
    assert.equal(row(document, "Side plank").querySelector(".suggestion-use").hidden, true);

    plank.querySelector(".suggestion-use").click();
    await waitFor(() => row(document, "Plank hold").querySelector("input[type='checkbox']").checked === true);
    const plankSaved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "plank").body);
    assert.equal(String(plankSaved.duration_seconds), "30");
    await waitFor(() => /2 × 30 sec/.test(row(document, "Plank hold").querySelector(".exercise-last").textContent));
    assert.doesNotMatch(row(document, "Plank hold").querySelector(".exercise-last").textContent, /side/);

    wall.querySelector(".suggestion-use").click();
    await waitFor(() => row(document, "Wall sit").querySelector("input[type='checkbox']").checked === true);
    const wallSaved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "wall").body);
    assert.equal(String(wallSaved.duration_seconds), "120");
    assert.equal(String(wallSaved.sets), "1");
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test("timed Use falls back to the prescription when last time has no duration", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const calls = [];
  const state = timedUseState({
    previousLogs: {
      "prev-side": { exercise_id: "prev-side", title: "Side plank", sets: 2, duration_seconds: null, updated_at: "2026-12-17T18:00:00Z" },
      "prev-plank": { exercise_id: "prev-plank", title: "Plank hold", sets: 2, updated_at: "2026-12-17T18:05:00Z" }
    }
  });
  const dom = await loadDashboard(state, calls);

  try {
    const { document } = dom.window;
    const side = row(document, "Side plank");
    assert.equal(side.elements.duration_value.value, "15");
    assert.equal(side.elements.duration_unit.value, "sec");
    assert.equal(side.elements.sets.value, "2");
    assert.equal(side.querySelector(".suggestion-use").hidden, false);
    assert.equal(side.querySelector("input[type='checkbox']").checked, false);
    assert.equal(side.querySelector(".exercise-last").textContent, "Last time · not logged yet");

    const plank = row(document, "Plank hold");
    assert.equal(plank.elements.duration_value.value, "30");
    assert.equal(plank.elements.sets.value, "2");

    const wall = row(document, "Wall sit");
    assert.equal(wall.elements.duration_value.value, "2");
    assert.equal(wall.elements.duration_unit.value, "min");
    assert.equal(wall.elements.sets.value, "1");
    assert.equal(wall.querySelector(".exercise-last").textContent, "");

    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(calls.some((call) => call.method === "POST" && call.url.includes("/exercise-log")), false);

    side.querySelector(".suggestion-use").click();
    await waitFor(() => row(document, "Side plank").querySelector("input[type='checkbox']").checked === true);
    const saved = JSON.parse(calls.find((call) => call.method === "POST" && call.url.includes("/exercise-log") && JSON.parse(call.body).exercise_id === "side").body);
    assert.equal(String(saved.duration_seconds), "15");
    assert.equal(String(saved.sets), "2");
    await waitFor(() => row(document, "Side plank").querySelector(".exercise-last").textContent === "Last: 2 sets");
    assert.doesNotMatch(row(document, "Side plank").querySelector(".exercise-last").textContent, /15/);
  } finally {
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});
