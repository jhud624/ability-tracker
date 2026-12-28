const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const warmupIds = ["wu-walk", "wu-circles", "wu-squat"];

function runInPage(context, code, filename) {
  new vm.Script(code, { filename }).runInContext(context);
}

function installClock(context) {
  runInPage(context, `
    const RealDate = Date;
    const nowMs = ${Date.parse("2026-11-16T15:00:00Z")};
    class ClockDate extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [nowMs]));
      }
      static now() { return nowMs; }
    }
    globalThis.Date = ClockDate;
  `, "clock.js");
}

function pageState() {
  return {
    revision: 4,
    goals: { primary: "Squat" },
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
          activity_id: "today",
          date: "2026-11-16",
          title: "Full-Body A",
          type: "strength",
          required_or_optional: "required",
          equipment: [],
          completion: { completed: false, subtasks: {} },
          subtasks: [
            { subtask_id: "wu-walk", title: "Warm-up: backward walking — 60 seconds" },
            { subtask_id: "wu-circles", title: "Warm-up: shoulder circles — 30 seconds" },
            { subtask_id: "wu-squat", title: "Warm-up: bodyweight squat — 8 easy reps" },
            { subtask_id: "squat", title: "Goblet squat — 3 sets of 8 reps" }
          ]
        }
      ]
    }
  };
}

async function waitFor(predicate) {
  let lastError = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      if (predicate()) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(lastError ? lastError.message : "timed out waiting for the dashboard");
}

function checkedWarmups(document) {
  return warmupIds.filter((id) => document.querySelector(`#today-list input[data-subtask-id="${id}"]`)?.checked);
}

test("rapid warm-up checks all remain saved and checked", async () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "UTC";
  const state = pageState();
  let writesInFlight = 0;
  let saveChain = Promise.resolve();
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const dom = new JSDOM(html, { url: "http://127.0.0.1:4173/", pretendToBeVisual: true, runScripts: "outside-only" });
  const { window } = dom;
  installClock(dom.getInternalVMContext());

  window.fetch = async (input, options = {}) => {
    const url = String(input?.url || input);
    const method = String(options.method || "GET").toUpperCase();
    const body = options.body ? String(options.body) : "";
    const respond = (status, payload) => ({
      status,
      ok: status >= 200 && status < 300,
      json: async () => payload
    });
    if (url.includes("/api/session")) return respond(200, { authenticated: true });
    if (url.includes("/api/coach-summary")) return respond(200, { summary_text: "Synthetic summary" });
    if (method === "GET" && url.includes("/api/state")) return respond(200, JSON.parse(JSON.stringify(state)));
    if (method === "PATCH" && /\/api\/activities\/[^/]+$/.test(url)) {
      writesInFlight += 1;
      const payload = JSON.parse(body);
      // The store applies one activity write at a time. Each response is the
      // store as of that write, so an earlier response does not yet contain
      // the checks the user has already tapped.
      const run = saveChain.then(async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
        const activity = state.active_plan.activities.find((item) => item.activity_id === "today");
        activity.completion = {
          ...(activity.completion || {}),
          subtasks: { ...(activity.completion?.subtasks || {}) }
        };
        activity.completion.subtasks[payload.subtask_id] = Boolean(payload.completed);
        state.revision = Number(state.revision || 0) + 1;
        return JSON.parse(JSON.stringify(state));
      });
      saveChain = run.then(() => {}, () => {});
      try {
        return respond(200, await run);
      } finally {
        writesInFlight -= 1;
      }
    }
    return respond(500, { error: "synthetic test does not save this write" });
  };

  for (const file of ["activity-summary.js", "today-list.js", "exercise-guidance.js", "movement-guides.js", "app.js"]) {
    runInPage(dom.getInternalVMContext(), fs.readFileSync(path.join(root, file), "utf8"), file);
  }

  const reverted = new Set();
  const seenChecked = new Set();
  const watch = window.setInterval(() => {
    for (const id of warmupIds) {
      const box = window.document.querySelector(`#today-list input[data-subtask-id="${id}"]`);
      if (!box) continue;
      if (box.checked) seenChecked.add(id);
      else if (seenChecked.has(id)) reverted.add(id);
    }
  }, 5);

  try {
    const { document } = window;
    await waitFor(() => document.querySelector("#today-list input[data-subtask-id='wu-walk']"));
    for (const id of warmupIds) {
      const box = document.querySelector(`#today-list input[data-subtask-id="${id}"]`);
      box.checked = true;
      box.dispatchEvent(new window.Event("change", { bubbles: true }));
    }

    await waitFor(() => {
      const saved = state.active_plan.activities.find((item) => item.activity_id === "today").completion.subtasks;
      return writesInFlight === 0 && warmupIds.every((id) => saved[id] === true);
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    window.clearInterval(watch);

    assert.equal(document.querySelector("#message").textContent.includes("busy"), false);
    assert.deepEqual(checkedWarmups(document), warmupIds);
    assert.deepEqual([...reverted], []);
    const saved = state.active_plan.activities.find((item) => item.activity_id === "today").completion.subtasks;
    for (const id of warmupIds) assert.equal(saved[id], true, id);
  } finally {
    window.clearInterval(watch);
    dom.window.close();
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});
