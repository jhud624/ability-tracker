const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildDefaultPlan,
  createCoachSummary,
  createDefaultState,
  createStreak,
  handleRequest,
  validatePlan
} = require("../server");

function request(handler, { method = "GET", path = "/", body = null, headers = {}, preParsedBody = false } = {}) {
  return new Promise((resolve) => {
    const chunks = [];
    const req = new (require("node:stream").Readable)({
      read() {
        if (body === null || preParsedBody) this.push(null);
        else {
          this.push(typeof body === "string" ? body : JSON.stringify(body));
          this.push(null);
        }
      }
    });
    req.method = method;
    req.url = path;
    if (preParsedBody) req.body = body || {};
    const resolvedHeaders = {
      host: "127.0.0.1",
      "content-type": "application/json",
      ...headers
    };
    if (process.env.COACH_LOOP_API_TOKEN && resolvedHeaders.authorization === undefined && resolvedHeaders.cookie === undefined) {
      resolvedHeaders.authorization = `Bearer ${process.env.COACH_LOOP_API_TOKEN}`;
    }
    req.headers = resolvedHeaders;
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(statusCode, responseHeaders) {
        this.statusCode = statusCode;
        this.headers = responseHeaders || {};
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({
          statusCode: this.statusCode,
          headers: this.headers,
          body: text ? JSON.parse(text) : null
        });
      }
    };
    handler(req, res);
  });
}

// Issues a request whose body is withheld until `release` has run to
// completion, so another request can be interleaved at a known point: after the
// handler's pre-lock store read, before it reaches updateStore.
function requestWithDeferredBody({ method, path, body, headers = {}, release }) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let released = false;
    const req = new (require("node:stream").Readable)({
      read() {
        if (released) return;
        released = true;
        release().then(() => {
          this.push(JSON.stringify(body));
          this.push(null);
        }, reject);
      }
    });
    req.method = method;
    req.url = path;
    req.headers = { host: "127.0.0.1", "content-type": "application/json", ...headers };
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(statusCode, responseHeaders) {
        this.statusCode = statusCode;
        this.headers = responseHeaders || {};
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ statusCode: this.statusCode, headers: this.headers, body: text ? JSON.parse(text) : null });
      }
    };
    handleRequest(req, res);
  });
}

test("buildDefaultPlan creates a weekly coach plan with stable activity shape", () => {
  const plan = buildDefaultPlan(new Date("2026-06-19T12:00:00"));
  const easyRun = plan.activities.find((activity) => activity.title === "Easy Run");
  const backHealth = plan.activities.find((activity) => activity.title.includes("Back Health"));

  assert.equal(plan.week_start_date, "2026-06-15");
  assert.equal(plan.activities.length, 7);
  assert.equal(plan.activities.filter((activity) => activity.type === "run").length, 3);
  assert.ok(plan.activities.every((activity) => activity.activity_id));
  assert.ok(plan.activities.every((activity) => Array.isArray(activity.subtasks)));
  assert.equal(easyRun.target.distance_miles, 3);
  assert.equal(easyRun.subtasks.length, 0);
  assert.deepEqual(backHealth.references, ["ref-atg-back-ability"]);
});

test("validatePlan accepts ChatGPT-style plan JSON and normalizes subtasks", () => {
  const plan = validatePlan({
    week_start_date: "2026-06-22",
    goals: ["Run three days"],
    activities: [
      {
        date: "2026-06-22",
        title: "Easy Run",
        type: "run",
        equipment: ["treadmill"],
        subtasks: ["Warm up", "Run easy"]
      }
    ]
  });

  assert.equal(plan.plan_id, "plan-2026-06-22");
  assert.equal(plan.activities[0].required_or_optional, "required");
  assert.deepEqual(plan.activities[0].equipment, ["treadmill"]);
  assert.equal(plan.activities[0].subtasks[0].title, "Warm up");
});

test("validatePlan preserves valid subtask log_mode values and drops invalid ones", () => {
  const plan = validatePlan({
    week_start_date: "2026-06-22",
    goals: ["Lift twice"],
    activities: [
      {
        date: "2026-06-22",
        title: "Lift",
        type: "lift",
        subtasks: [
          { title: "Warmup: bodyweight squat — 3x10", log_mode: "strength" },
          { title: "Plank hold", log_mode: "TIMED" },
          { title: "Sled push", tracking: "loaded-timed" },
          { title: "Log difficulty", log_mode: "check" },
          { title: "Curl", log_mode: "bogus" }
        ]
      }
    ]
  });

  const subtasks = plan.activities[0].subtasks;
  assert.equal(subtasks[0].log_mode, "strength");
  assert.equal(subtasks[1].log_mode, "timed");
  assert.equal(subtasks[2].log_mode, "loaded-timed");
  assert.equal(subtasks[3].log_mode, "check");
  assert.equal(subtasks[4].log_mode, undefined);
});

test("validatePlan defaults warm-ups and unloaded mobility to check and keeps an explicit progression", () => {
  const plan = validatePlan({
    week_start_date: "2026-06-22",
    goals: ["Lift twice"],
    activities: [
      {
        date: "2026-06-22",
        title: "Lift",
        type: "lift",
        subtasks: [
          { title: "Warm-up: backward walking — 60 seconds" },
          { title: "Warm-up: shoulder circles — 30 seconds" },
          { title: "Cool-down: supine hamstring stretch — 30 seconds per side" },
          { title: "Couch stretch — 45 sec each side" },
          { title: "Warmup: bodyweight squat — 3x10", log_mode: "strength" },
          { title: "Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)", progression: "down" },
          { title: "Farmer carry — 40 seconds" },
          { title: "Plank hold", log_mode: "timed" },
          { title: "Curl", progression: "sideways" }
        ]
      }
    ]
  });
  const subtasks = plan.activities[0].subtasks;
  assert.equal(subtasks[0].log_mode, "check");
  assert.equal(subtasks[1].log_mode, "check");
  assert.equal(subtasks[2].log_mode, "check");
  assert.equal(subtasks[3].log_mode, "check");
  assert.equal(subtasks[4].log_mode, "strength");
  assert.equal(subtasks[5].log_mode, undefined);
  assert.equal(subtasks[5].progression, "down");
  assert.equal(subtasks[6].log_mode, undefined);
  assert.equal(subtasks[7].log_mode, "timed");
  assert.equal(subtasks[8].progression, undefined);
});

test("createDefaultState seeds inferred gear inventory", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const names = store.gear.map((item) => item.name);

  assert.ok(names.includes("Weighted vest"));
  assert.ok(names.includes("Treadmill"));
  assert.ok(store.gear.find((item) => item.gear_id === "gear-weighted-vest").notes.includes("Hiking"));
  assert.deepEqual(store.planning_periods, []);
});

test("planning periods persist into planning context and can be removed", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-planning-period-test-`);

  try {
    const created = await request(handleRequest, {
      method: "POST",
      path: "/api/planning-periods/upsert",
      body: {
        planning_periods: [{
          period_id: "period-august-vacation",
          title: "August vacation",
          start_date: "2026-08-17",
          end_date: "2026-08-28",
          reason: "vacation",
          training_load: "full_deload",
          notes: "Optional walking and mobility only."
        }]
      }
    });
    assert.equal(created.statusCode, 200);
    assert.equal(created.body.planning_periods[0].period_id, "period-august-vacation");

    const context = await request(handleRequest, { path: "/api/planning-context" });
    assert.equal(context.body.planning_periods[0].start_date, "2026-08-17");
    assert.match(context.body.planning_guidance.join(" "), /Never schedule required work inside a full_deload/);

    const invalid = await request(handleRequest, {
      method: "POST",
      path: "/api/planning-periods/upsert",
      body: {
        title: "Backwards",
        start_date: "2026-08-28",
        end_date: "2026-08-17",
        reason: "vacation",
        training_load: "reduced"
      }
    });
    assert.equal(invalid.statusCode, 400);
    assert.match(invalid.body.error, /end_date must be on or after start_date/);

    const removed = await request(handleRequest, {
      method: "DELETE",
      path: "/api/planning-periods/period-august-vacation"
    });
    assert.equal(removed.statusCode, 200);
    assert.deepEqual(removed.body.planning_periods, []);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});

test("exercise glossary stores sourced movement guides and rejects ambiguous aliases", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-glossary-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  const splitSquat = {
    canonical_name: "ATG split squat",
    aliases: ["Split squat stretch"],
    description: "A supported single-leg strength and mobility movement.",
    instructions: ["Use a stable support", "Lower under control", "Drive through the front foot"],
    cues: ["Keep the front heel down"],
    cautions: ["Use a pain-free range"],
    equipment: ["stable support"],
    source_title: "Split Squat Exercise Guide",
    source_publisher: "Example Training Organization",
    source_url: "https://example.org/exercises/split-squat",
    video_url: "https://www.youtube.com/watch?v=qfpkwZlG-cs"
  };

  try {
    const empty = await request(handleRequest, { path: "/api/exercise-glossary" });
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.body, []);

    const created = await request(handleRequest, {
      method: "POST",
      path: "/api/exercise-glossary/upsert",
      body: { entries: [splitSquat] }
    });
    assert.equal(created.statusCode, 200);
    assert.equal(created.body.exercise_glossary.length, 1);
    assert.match(created.body.exercise_glossary[0].glossary_id, /^exercise-/);
    assert.equal(created.body.exercise_glossary[0].canonical_name, "ATG split squat");
    assert.equal(created.body.audit_events.at(-1).action, "exercise_glossary.upsert");

    const updated = await request(handleRequest, {
      method: "POST",
      path: "/api/exercise-glossary/upsert",
      body: {
        entry: {
          ...splitSquat,
          description: "Updated plain-language guidance.",
          aliases: ["Split squat stretch", "Supported ATG split squat"]
        }
      }
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.body.exercise_glossary.length, 1);
    assert.equal(updated.body.exercise_glossary[0].description, "Updated plain-language guidance.");

    const conflict = await request(handleRequest, {
      method: "POST",
      path: "/api/exercise-glossary/upsert",
      body: {
        entry: {
          ...splitSquat,
          canonical_name: "Different movement",
          aliases: ["Split squat stretch"]
        }
      }
    });
    assert.equal(conflict.statusCode, 400);
    assert.match(conflict.body.error, /already claimed/);

    const planningContext = await request(handleRequest, { path: "/api/planning-context" });
    assert.equal(planningContext.body.exercise_glossary.length, 1);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("private read endpoints require owner auth when an API token is configured", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-read-auth-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const denied = await request(handleRequest, {
      path: "/api/state",
      headers: { authorization: "" }
    });
    assert.equal(denied.statusCode, 401);

    const allowed = await request(handleRequest, {
      path: "/api/state",
      headers: { authorization: "Bearer test-token" }
    });
    assert.equal(allowed.statusCode, 200);
    assert.ok(allowed.body.health);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("validatePlan rejects plans without activities", () => {
  assert.throws(
    () => validatePlan({ week_start_date: "2026-06-22", goals: ["Train"], activities: [] }),
    /at least one activity/
  );
});

test("validatePlan rejects plans without weekly goals", () => {
  assert.throws(
    () => validatePlan({
      week_start_date: "2026-06-22",
      activities: [{ date: "2026-06-22", title: "Easy Run", type: "run", subtasks: [] }]
    }),
    /at least one weekly goal/
  );
});

test("validatePlan rejects strength, lift, and mobility activities without movement subtasks", () => {
  for (const type of ["strength", "lift", "mobility"]) {
    assert.throws(
      () => validatePlan({
        week_start_date: "2026-06-22",
        goals: ["Train"],
        activities: [{ date: "2026-06-22", title: "Incomplete workout", type, subtasks: [] }]
      }),
      /movement-level rows/
    );
  }
});

test("validatePlan keeps runs optional when target.optional is the legacy source", () => {
  const plan = validatePlan({
    week_start_date: "2026-06-22",
    goals: ["Run"],
    activities: [{
      date: "2026-06-27",
      title: "Optional shakeout",
      type: "run",
      target: { optional: true },
      subtasks: []
    }]
  });

  assert.equal(plan.activities[0].required_or_optional, "optional");
});

test("validatePlan rejects duplicate activity IDs and dates outside the plan week", () => {
  assert.throws(
    () => validatePlan({
      week_start_date: "2026-06-22",
      goals: ["Run"],
      activities: [{ activity_id: "run-1", date: "2026-06-29", title: "Late run", type: "run", subtasks: [] }]
    }),
    /within the plan week/
  );

  assert.throws(
    () => validatePlan({
      week_start_date: "2026-06-22",
      goals: ["Run"],
      activities: [
        { activity_id: "run-1", date: "2026-06-22", title: "Run one", type: "run", subtasks: [] },
        { activity_id: "run-1", date: "2026-06-23", title: "Run two", type: "run", subtasks: [] }
      ]
    }),
    /must be unique/
  );
});

test("validatePlan requires movement subtasks for unrecognized workout types", () => {
  for (const type of ["workout", "gym", "circuit", "resistance"]) {
    assert.throws(
      () => validatePlan({
        week_start_date: "2026-06-22",
        goals: ["Train"],
        activities: [{ date: "2026-06-22", title: "Incomplete workout", type, subtasks: [] }]
      }),
      /movement-level rows/,
      `type "${type}" should require movement subtasks`
    );
  }
});

test("validatePlan still allows activity-level logging for runs, vest work, rest, and other", () => {
  for (const type of ["run", "weighted_vest", "rest", "other"]) {
    const plan = validatePlan({
      week_start_date: "2026-06-22",
      goals: ["Train"],
      activities: [{ date: "2026-06-22", title: "Session", type, subtasks: [] }]
    });
    assert.equal(plan.activities[0].type, type);
  }
});

test("an explicit required_or_optional wins over a legacy target.optional flag", () => {
  const plan = validatePlan({
    week_start_date: "2026-06-22",
    goals: ["Run"],
    activities: [{
      date: "2026-06-27",
      title: "Long run",
      type: "run",
      required_or_optional: "required",
      target: { optional: true },
      subtasks: []
    }]
  });

  assert.equal(plan.activities[0].required_or_optional, "required");
});

test("day plan update replaces only one date in the active week", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-day-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const originalActivities = before.body.active_plan.activities;
    const date = originalActivities[0].date;
    const untouchedDate = originalActivities.find((activity) => activity.date !== date).date;
    const untouchedBefore = originalActivities.filter((activity) => activity.date === untouchedDate).map((activity) => activity.activity_id);

    const response = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Adjusted Upper Body",
            type: "strength",
            required_or_optional: "required",
            equipment: ["dumbbells"],
            subtasks: ["Incline curl", "Cable pressdown"]
          }
        ]
      }
    });

    assert.equal(response.statusCode, 200);
    const updatedActivities = response.body.active_plan.activities;
    assert.deepEqual(updatedActivities.filter((activity) => activity.date === date).map((activity) => activity.title), ["Adjusted Upper Body"]);
    assert.deepEqual(updatedActivities.filter((activity) => activity.date === untouchedDate).map((activity) => activity.activity_id), untouchedBefore);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("weekly plan import preserves untouched existing dates in the same week", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-plan-merge-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const originalActivities = before.body.active_plan.activities;
    const replaceDate = originalActivities[0].date;
    const replaceActivity = originalActivities.find((activity) => activity.date === replaceDate);
    const untouchedDate = originalActivities.find((activity) => activity.date !== replaceDate).date;
    const untouchedBefore = originalActivities.filter((activity) => activity.date === untouchedDate).map((activity) => activity.activity_id);

    const blankLog = await request(handleRequest, {
      method: "POST",
      path: `/api/activities/${encodeURIComponent(replaceActivity.activity_id)}/exercise-log`,
      headers: { authorization: "Bearer test-token" },
      body: {
        exercise_id: "activity",
        title: replaceActivity.title,
        weight_lbs: null,
        sets: null,
        reps: null,
        duration_seconds: null
      }
    });
    assert.equal(blankLog.statusCode, 200);

    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        week_start_date: before.body.active_plan.week_start_date,
        goals: ["Preserve training consistency"],
        activities: [
          {
            activity_id: replaceActivity.activity_id,
            date: replaceDate,
            title: "Merged Replacement",
            type: "lift",
            subtasks: ["Incline curl 3x10"]
          }
        ]
      }
    });

    assert.equal(response.statusCode, 201);
    const updatedActivities = response.body.active_plan.activities;
    assert.deepEqual(updatedActivities.filter((activity) => activity.date === replaceDate).map((activity) => activity.title), ["Merged Replacement"]);
    assert.deepEqual(updatedActivities.filter((activity) => activity.date === untouchedDate).map((activity) => activity.activity_id), untouchedBefore);
    assert.equal(updatedActivities.find((activity) => activity.activity_id === replaceActivity.activity_id).exercise_logs.activity, undefined);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("plan import rejects an activity that reuses a preserved activity's ID on another date", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-merge-id-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const activities = before.body.active_plan.activities;
    const importDate = activities[0].date;
    // An activity on a date the import leaves untouched, so the merge preserves it.
    const preserved = activities.find((activity) => activity.date !== importDate);

    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        week_start_date: before.body.active_plan.week_start_date,
        goals: ["Stay consistent"],
        activities: [
          { activity_id: preserved.activity_id, date: importDate, title: "Reused ID", type: "run", subtasks: [] }
        ]
      }
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.error, /must be unique/);

    const after = await request(handleRequest, { path: "/api/state" });
    assert.deepEqual(
      after.body.active_plan.activities.map((activity) => activity.activity_id),
      activities.map((activity) => activity.activity_id)
    );
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("plan import rejects an activity ID already claimed by another week", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-cross-week-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const weekStart = before.body.active_plan.week_start_date;
    const existing = before.body.active_plan.activities[0];

    const completed = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(existing.activity_id)}`,
      headers: { authorization: "Bearer test-token" },
      body: { completed: true }
    });
    assert.equal(completed.statusCode, 200);

    const nextWeekStart = (() => {
      const next = new Date(`${weekStart}T12:00:00`);
      next.setDate(next.getDate() + 7);
      return next.toISOString().slice(0, 10);
    })();

    // completions/feedback/exercise_logs are global maps keyed by activity_id,
    // so reusing an ID across weeks makes a new workout inherit old state.
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        week_start_date: nextWeekStart,
        goals: ["Next week"],
        activities: [
          { activity_id: existing.activity_id, date: nextWeekStart, title: "Brand new session", type: "run", subtasks: [] }
        ]
      }
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.error, /already used by the week of/);

    // Re-importing the same week may still reuse its own IDs.
    const sameWeek = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        week_start_date: weekStart,
        goals: ["This week"],
        activities: [
          { activity_id: existing.activity_id, date: existing.date, title: "Reworked session", type: "run", subtasks: [] }
        ]
      }
    });
    assert.equal(sameWeek.statusCode, 201);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("plan import rejects duplicate subtask IDs within an activity", () => {
  assert.throws(
    () => validatePlan({
      week_start_date: "2026-06-22",
      goals: ["Train"],
      activities: [{
        date: "2026-06-22",
        title: "Push Day",
        type: "lift",
        subtasks: [
          { subtask_id: "dup", title: "Bench 3x5" },
          { subtask_id: "dup", title: "Overhead press 3x5" }
        ]
      }]
    }),
    /subtask_id must be unique within the activity/
  );

  // A supplied ID must not collide with a generated one either.
  assert.throws(
    () => validatePlan({
      week_start_date: "2026-06-22",
      goals: ["Train"],
      activities: [{
        activity_id: "push-day",
        date: "2026-06-22",
        title: "Push Day",
        type: "lift",
        subtasks: ["Bench 3x5", { subtask_id: "push-day-task-1", title: "Overhead press 3x5" }]
      }]
    }),
    /subtask_id must be unique within the activity/
  );
});

test("a day update racing a weekly import never lands activities outside the active week", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-race-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const weekStart = before.body.active_plan.week_start_date;
    const nextWeekStart = (() => {
      const next = new Date(`${weekStart}T12:00:00`);
      next.setDate(next.getDate() + 7);
      return next.toISOString().slice(0, 10);
    })();

    // Park the day update inside readJsonBody, after it has taken its pre-lock
    // read of the active plan but before it reaches updateStore. The import then
    // activates a different week underneath it, so a check against that pre-lock
    // plan would admit a week-N date into the week-N+1 plan.
    const dayUpdate = requestWithDeferredBody({
      method: "PUT",
      path: `/api/plans/current/days/${weekStart}`,
      headers: { authorization: "Bearer test-token" },
      body: { activities: [{ title: "Raced Session", type: "run", subtasks: [] }] },
      release: async () => {
        const imported = await request(handleRequest, {
          method: "POST",
          path: "/api/plans/import",
          headers: { authorization: "Bearer test-token" },
          body: {
            week_start_date: nextWeekStart,
            goals: ["Next week"],
            activities: [{ date: nextWeekStart, title: "Next Week Run", type: "run", subtasks: [] }]
          }
        });
        assert.equal(imported.statusCode, 201);
        assert.equal(imported.body.active_plan.week_start_date, nextWeekStart);
      }
    });

    const raced = await dayUpdate;
    assert.equal(raced.statusCode, 400);
    assert.match(raced.body.error, /within the plan week/);

    const after = await request(handleRequest, { path: "/api/state" });
    for (const plan of after.body.plans) {
      const lastDay = (() => {
        const end = new Date(`${plan.week_start_date}T12:00:00`);
        end.setDate(end.getDate() + 6);
        return end.toISOString().slice(0, 10);
      })();
      for (const activity of plan.activities) {
        assert.ok(
          activity.date >= plan.week_start_date && activity.date <= lastDay,
          `${activity.title} (${activity.date}) escaped the week of ${plan.week_start_date}`
        );
      }
    }
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("day plan update rejects duplicate activity IDs and dates outside the plan week", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-day-id-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const plan = before.body.active_plan;
    const date = plan.activities[0].date;
    const preserved = plan.activities.find((activity) => activity.date !== date);

    const duplicateWithinDay = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          { activity_id: "collide-1", title: "Session A", type: "run", subtasks: [] },
          { activity_id: "collide-1", title: "Session B", type: "run", subtasks: [] }
        ]
      }
    });
    assert.equal(duplicateWithinDay.statusCode, 400);
    assert.match(duplicateWithinDay.body.error, /must be unique/);

    const duplicateAcrossWeek = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [{ activity_id: preserved.activity_id, title: "Reused ID", type: "run", subtasks: [] }]
      }
    });
    assert.equal(duplicateAcrossWeek.statusCode, 400);
    assert.match(duplicateAcrossWeek.body.error, /must be unique/);

    const outsideWeek = await request(handleRequest, {
      method: "PUT",
      path: "/api/plans/current/days/2030-01-01",
      headers: { authorization: "Bearer test-token" },
      body: { activities: [{ title: "Far future run", type: "run", subtasks: [] }] }
    });
    assert.equal(outsideWeek.statusCode, 400);
    assert.match(outsideWeek.body.error, /within the plan week/);

    const untypedWorkout = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: { activities: [{ title: "Full Gym Session", type: "workout", subtasks: [] }] }
    });
    assert.equal(untypedWorkout.statusCode, 400);
    assert.match(untypedWorkout.body.error, /movement-level rows/);

    const after = await request(handleRequest, { path: "/api/state" });
    assert.deepEqual(
      after.body.active_plan.activities.map((activity) => activity.activity_id),
      plan.activities.map((activity) => activity.activity_id)
    );
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health auto export payload imports workouts and metrics", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-health-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "workout-1",
            name: "Outdoor Run",
            startDate: "2026-06-30T10:00:00-04:00",
            duration: { qty: 1800, units: "sec" },
            distance: { qty: 5, units: "km" },
            averageHeartRate: { qty: 145, units: "count/min" },
            activeEnergyBurned: { qty: 320, units: "kcal" },
            totalEnergy: { qty: 380, units: "kcal" },
            elevationUp: { qty: 84, units: "ft" },
            temperature: { qty: 72, units: "degF" },
            humidity: { qty: 64, units: "%" },
            stepCadence: { qty: 162, units: "steps/min" },
            avgSpeed: { qty: 5, units: "mi" },
            maxSpeed: { qty: 7.2, units: "mph" },
            heartRateData: [
              { Avg: 130, date: "2026-06-30 10:00:00 -0400" },
              { Avg: 140, date: "2026-06-30 10:10:00 -0400" },
              { Avg: 150, date: "2026-06-30 10:20:00 -0400" },
              { Avg: 160, date: "2026-06-30 10:30:00 -0400" }
            ],
            heartRateRecovery: [
              { Avg: 158, date: "2026-06-30 10:30:00 -0400" },
              { Avg: 138, date: "2026-06-30 10:31:00 -0400" }
            ],
            walkingAndRunningDistance: [
              { qty: 0.11, units: "mi", date: "2026-06-30 10:00:00 -0400" },
              { qty: 0.1, units: "mi", date: "2026-06-30 10:10:00 -0400" },
              { qty: 0.09, units: "mi", date: "2026-06-30 10:20:00 -0400" },
              { qty: 0.08, units: "mi", date: "2026-06-30 10:30:00 -0400" }
            ],
            stepCount: [
              { qty: 1000, date: "2026-06-30 10:00:00 -0400" },
              { qty: 900, date: "2026-06-30 10:15:00 -0400" }
            ],
            basalEnergy: [
              { qty: 30, units: "kcal", date: "2026-06-30 10:00:00 -0400" },
              { qty: 31, units: "kcal", date: "2026-06-30 10:15:00 -0400" }
            ]
          }
        ],
        metrics: [
          {
            name: "step_count",
            data: [{ date: "2026-06-30 10:00:00 -0400", qty: 9300 }]
          },
          {
            name: "resting_heart_rate",
            data: [{ date: "2026-06-30 07:00:00 -0400", qty: 58 }]
          },
          {
            name: "heart_rate_variability_sdnn",
            data: [{ date: "2026-06-30 07:05:00 -0400", qty: 62 }]
          }
        ]
      }
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.health.actual_workouts[0].type, "run");
    assert.equal(response.body.health.actual_workouts[0].duration_minutes, 30);
    assert.equal(Math.round(response.body.health.actual_workouts[0].distance_miles * 100) / 100, 3.11);
    assert.equal(response.body.health.actual_workouts[0].active_energy_kcal, 320);
    assert.equal(response.body.health.actual_workouts[0].basal_energy_kcal, 61);
    assert.equal(response.body.health.actual_workouts[0].total_energy_kcal, 380);
    assert.equal(response.body.health.actual_workouts[0].elevation_gain.qty, 84);
    assert.equal(response.body.health.actual_workouts[0].temperature.qty, 72);
    assert.equal(response.body.health.actual_workouts[0].humidity.qty, 64);
    assert.equal(response.body.health.actual_workouts[0].step_cadence.qty, 162);
    assert.equal(response.body.health.actual_workouts[0].avg_speed.units, "mph");
    assert.equal(response.body.health.actual_workouts[0].total_steps, 1900);
    assert.equal(response.body.health.actual_workouts[0].heart_rate_series.length, 4);
    assert.equal(response.body.health.actual_workouts[0].heart_rate_series[0].offset_seconds, 0);
    assert.equal(response.body.health.actual_workouts[0].heart_rate_series[3].avg_bpm, 160);
    assert.equal(response.body.health.actual_workouts[0].heart_rate_recovery.drop_bpm, 20);
    assert.equal(response.body.health.actual_workouts[0].heart_rate_drift.drift_bpm, 20);
    assert.equal(response.body.health.actual_workouts[0].pace_drift.slowdown_percent, 19);
    assert.equal(response.body.health.daily_metrics[0].steps, 9300);
    assert.equal(response.body.health.daily_metrics[0].resting_heart_rate, 58);
    assert.equal(response.body.health.daily_metrics[0].hrv_ms, 62);
    assert.equal(response.body.health.imports[0].source, "health_auto_export");
    assert.equal(response.body.health.imports[0].normalized_actual_workouts, 1);
    assert.equal(response.body.health.imports[0].normalized_daily_metrics, 1);

    const status = await request(handleRequest, { path: "/api/health/import-status" });
    assert.equal(status.body.actual_workouts_count, 1);
    assert.equal(status.body.latest_imports[0].payload.shapes.workouts.type, "array");
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health auto export stores body mass, body fat, and BMI without changing existing health rows", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  const dataDir = fs.mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-body-metrics-test-`);
  process.env.COACH_LOOP_DATA_DIR = dataDir;
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  // 82.4 kg → 181.7 lb (× 2.20462, rounded to 0.1). lb and lbs values stay in pounds.
  // Body fat units "%" are stored as given, so 18.5, 21.4, and 1 stay. BMI 23.76 → 23.8.
  // Stone and a weight sample with no units are skipped. The step_count inside data.metrics
  // does not create a daily row.
  const haePayload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "hae-body-metrics.json"), "utf8"));
  const reading = (metric, date, value, source) => ({
    measurement_id: `${metric}|${date}|${source || ""}`,
    metric,
    date,
    day: date.slice(0, 10),
    value,
    units: metric === "body_mass" ? "lb" : metric === "body_fat_percentage" ? "%" : null,
    source
  });
  const july2 = "2026-07-02 07:30:00 -0400";
  const july3 = "2026-07-03 08:05:00 -0400";
  const expectedMeasurements = [
    reading("body_fat_percentage", july2, 18.5, "Hume"),
    reading("body_mass", july2, 181, "Apple Watch"),
    reading("body_mass", july2, 181.7, "Hume"),
    reading("body_mass_index", july2, 24.2, "Hume"),
    reading("body_fat_percentage", july3, 21.4, "Renpho"),
    reading("body_mass", july3, 190.5, null),
    reading("body_mass_index", july3, 23.8, null),
    reading("body_fat_percentage", "2026-07-04 08:00:00 -0400", 1, "Hume"),
    reading("body_mass", "2026-07-06 08:10:00 -0400", 188, "Withings")
  ];

  try {
    await request(handleRequest, { path: "/api/state" });
    const storePath = path.join(dataDir, "store.json");
    const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
    store.health = {
      actual_workouts: [
        {
          id: "legacy-run-1",
          name: "Outdoor Run",
          start: "2026-06-01 08:00:00 -0400",
          duration: 600
        }
      ],
      daily_metrics: [
        {
          metric_id: "2026-06-01",
          date: "2026-06-01",
          steps: 4321,
          resting_heart_rate: 55,
          hrv_ms: 70,
          sleep_hours: 7.5,
          active_energy_kcal: 400
        }
      ],
      imports: [
        {
          import_id: "legacy-import-1",
          source: "health_auto_export",
          received_at: "2026-06-01T12:00:00.000Z",
          payload: { top_level_keys: ["workouts"], shapes: {} },
          normalized_actual_workouts: 1,
          normalized_daily_metrics: 1
        }
      ]
    };
    fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`);

    const before = await request(handleRequest, { path: "/api/state" });
    assert.equal(before.statusCode, 200);
    assert.equal(before.body.health.actual_workouts[0].actual_id, "legacy-run-1");
    assert.equal(before.body.health.actual_workouts[0].duration_minutes, 10);
    assert.equal(before.body.health.daily_metrics[0].steps, 4321);
    assert.equal(before.body.health.daily_metrics[0].resting_heart_rate, 55);
    assert.equal(before.body.health.daily_metrics[0].hrv_ms, 70);
    assert.equal(before.body.health.daily_metrics[0].sleep_hours, 7.5);
    assert.equal(before.body.health.daily_metrics[0].active_energy_kcal, 400);
    assert.equal(before.body.health.imports[0].import_id, "legacy-import-1");
    assert.deepEqual(before.body.health.body_measurements, []);
    assert.deepEqual(before.body.health.latest_weigh_ins, []);

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: haePayload
    });
    assert.equal(imported.statusCode, 200);
    assert.deepEqual(imported.body.health.body_measurements, expectedMeasurements);
    assert.deepEqual(imported.body.health.latest_weigh_ins, [
      reading("body_mass", "2026-07-06 08:10:00 -0400", 188, "Withings"),
      reading("body_mass", july3, 190.5, null),
      reading("body_mass", july2, 181, "Apple Watch"),
      reading("body_mass", july2, 181.7, "Hume")
    ]);
    assert.deepEqual(
      imported.body.health.actual_workouts.find((actual) => actual.actual_id === "legacy-run-1"),
      before.body.health.actual_workouts[0]
    );
    assert.deepEqual(
      imported.body.health.daily_metrics.find((metric) => metric.date === "2026-06-01"),
      before.body.health.daily_metrics[0]
    );
    assert.deepEqual(imported.body.health.imports[0], before.body.health.imports[0]);
    assert.equal(imported.body.health.daily_metrics.length, 1);
    assert.equal(imported.body.health.daily_metrics.find((metric) => metric.date === "2026-07-01"), undefined);
    const importedWorkout = imported.body.health.actual_workouts.find((actual) => actual.actual_id === "body-metrics-workout-1");
    assert.equal(importedWorkout.type, "run");
    assert.equal(importedWorkout.duration_minutes, 20);
    assert.equal(importedWorkout.distance_miles, 2);
    assert.equal(imported.body.health.imports.at(-1).source, "health_auto_export");
    assert.equal(imported.body.health.imports.at(-1).normalized_actual_workouts, 1);
    assert.equal(imported.body.health.imports.at(-1).normalized_daily_metrics, 0);
    assert.equal(imported.body.health.imports.length, 2);

    const saved = JSON.parse(fs.readFileSync(storePath, "utf8"));
    assert.equal(saved.health.latest_weigh_ins, undefined);
    assert.equal(saved.health.body_measurements.length, expectedMeasurements.length);

    const replayed = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: haePayload
    });
    assert.equal(replayed.statusCode, 200);
    assert.deepEqual(replayed.body.health.body_measurements, expectedMeasurements);
    assert.deepEqual(replayed.body.health.latest_weigh_ins, imported.body.health.latest_weigh_ins);
    assert.equal(replayed.body.health.actual_workouts.length, imported.body.health.actual_workouts.length);
    assert.equal(replayed.body.health.daily_metrics.length, 1);
    assert.deepEqual(
      replayed.body.health.actual_workouts.find((actual) => actual.actual_id === "legacy-run-1"),
      before.body.health.actual_workouts[0]
    );
    assert.deepEqual(
      replayed.body.health.daily_metrics.find((metric) => metric.date === "2026-06-01"),
      before.body.health.daily_metrics[0]
    );
    assert.deepEqual(replayed.body.health.imports[0], before.body.health.imports[0]);
    assert.equal(replayed.body.health.imports.length, 3);

    const followUp = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        metrics: [
          {
            name: "step_count",
            data: [
              { date: "2026-07-08 10:00:00 -0400", qty: 1000 },
              { date: "2026-07-08 11:00:00 -0400", qty: 500 }
            ]
          },
          {
            name: "resting_heart_rate",
            data: [
              { date: "2026-07-08 07:00:00 -0400", qty: 57 },
              { date: "2026-07-08 07:30:00 -0400", qty: 59 }
            ]
          },
          {
            name: "heart_rate_variability_sdnn",
            data: [{ date: "2026-07-08 07:05:00 -0400", qty: 61 }]
          },
          {
            name: "sleep_analysis",
            data: [{ date: "2026-07-08 00:00:00 -0400", qty: 420 }]
          },
          {
            name: "active_energy",
            data: [{ date: "2026-07-08 18:00:00 -0400", qty: 450 }]
          }
        ]
      }
    });
    assert.equal(followUp.statusCode, 200);
    assert.deepEqual(followUp.body.health.body_measurements, expectedMeasurements);
    const followUpDay = followUp.body.health.daily_metrics.find((metric) => metric.date === "2026-07-08");
    assert.equal(followUpDay.steps, 1500);
    assert.equal(followUpDay.resting_heart_rate, 58);
    assert.equal(followUpDay.hrv_ms, 61);
    assert.equal(followUpDay.sleep_hours, 7);
    assert.equal(followUpDay.active_energy_kcal, 450);
    assert.deepEqual(
      followUp.body.health.daily_metrics.find((metric) => metric.date === "2026-06-01"),
      before.body.health.daily_metrics[0]
    );
    assert.equal(followUp.body.health.daily_metrics.find((metric) => metric.date === "2026-07-01"), undefined);
    assert.equal(followUp.body.health.daily_metrics.length, 2);
    assert.deepEqual(
      followUp.body.health.actual_workouts.find((actual) => actual.actual_id === "legacy-run-1"),
      before.body.health.actual_workouts[0]
    );
    assert.deepEqual(followUp.body.health.imports[0], before.body.health.imports[0]);
    assert.equal(followUp.body.health.actual_workouts.length, 2);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("HAE data.metrics does not overwrite daily steps or sleep", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-hae-envelope-guard-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";
  const day = "2026-08-01";

  async function postMetrics(body) {
    return request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body
    });
  }

  try {
    const seeded = await request(handleRequest, {
      method: "POST",
      path: "/api/health/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        daily_metrics: [{
          metric_id: day,
          date: day,
          steps: 9000,
          sleep_hours: 7.5
        }]
      }
    });
    const original = seeded.body.health.daily_metrics.find((metric) => metric.date === day);
    assert.equal(original.steps, 9000);
    assert.equal(original.sleep_hours, 7.5);

    const looseNames = await postMetrics({
      data: {
        metrics: [
          { name: "step_count", units: "count", data: [{ date: `${day} 12:00:00 -0400`, qty: 3000 }] },
          { name: "walking_step_length", units: "in", data: [{ date: `${day} 12:00:00 -0400`, qty: 28.5 }] },
          { name: "apple_sleeping_wrist_temperature", units: "degF", data: [{ date: `${day} 08:00:00 -0400`, qty: 97.1 }] },
          { name: "body_mass", units: "lb", data: [{ date: `${day} 07:00:00 -0400`, qty: 180, source: "Hume" }] }
        ]
      }
    });
    assert.deepEqual(looseNames.body.health.daily_metrics.find((metric) => metric.date === day), original);
    assert.equal(looseNames.body.health.daily_metrics.length, 1);
    assert.equal(looseNames.body.health.body_measurements.length, 1);
    assert.equal(looseNames.body.health.body_measurements[0].value, 180);
    assert.equal(looseNames.body.health.body_measurements[0].source, "Hume");

    const sleepHours = await postMetrics({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            units: "hr",
            data: [{ date: `${day} 00:00:00 -0400`, qty: 7.5 }]
          },
          { name: "body_mass", units: "lb", data: [{ date: "2026-08-02 07:00:00 -0400", qty: 181, source: "Hume" }] }
        ]
      }
    });
    assert.deepEqual(sleepHours.body.health.daily_metrics.find((metric) => metric.date === day), original);
    assert.equal(sleepHours.body.health.daily_metrics.length, 1);
    assert.equal(sleepHours.body.health.body_measurements.length, 2);
    assert.equal(sleepHours.body.health.body_measurements.some((reading) => reading.value === 181), true);

    const sleepStages = await postMetrics({
      data: {
        metrics: [
          {
            name: "sleep_analysis",
            data: [{ date: `${day} 00:00:00 -0400`, asleep: 6.5, inBed: 7.2 }]
          },
          { name: "body_mass_index", units: "count", data: [{ date: "2026-08-03 07:00:00 -0400", qty: 24, source: "Hume" }] }
        ]
      }
    });
    assert.deepEqual(sleepStages.body.health.daily_metrics.find((metric) => metric.date === day), original);
    assert.equal(sleepStages.body.health.daily_metrics.length, 1);
    assert.equal(sleepStages.body.health.daily_metrics[0].steps, 9000);
    assert.equal(sleepStages.body.health.daily_metrics[0].sleep_hours, 7.5);
    assert.equal(sleepStages.body.health.body_measurements.length, 3);
    assert.equal(sleepStages.body.health.body_measurements.some((reading) => reading.metric === "body_mass_index" && reading.value === 24), true);

    const nullSleep = await postMetrics({
      metrics: [
        { name: "sleep_analysis", data: [{ date: `${day} 00:00:00 -0400`, asleep: 6.5, inBed: 7.2 }] }
      ]
    });
    assert.deepEqual(nullSleep.body.health.daily_metrics.find((metric) => metric.date === day), original);
    assert.equal(nullSleep.body.health.daily_metrics.length, 1);
    assert.equal(nullSleep.body.health.body_measurements.length, 3);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("body fat with percent units is stored as given", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-body-fat-units-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          metrics: [
            {
              name: "body_fat_percentage",
              units: "%",
              data: [
                { date: "2026-09-01 08:00:00 -0400", qty: 1, source: "Hume" },
                { date: "2026-09-01 08:05:00 -0400", qty: 18.5, source: "Hume" }
              ]
            },
            {
              name: "body_fat_percentage",
              data: [
                { date: "2026-09-02 08:00:00 -0400", qty: 0.185, source: "Hume" },
                { date: "2026-09-02 08:05:00 -0400", qty: 1, source: "Hume" }
              ]
            },
            {
              name: "body_fat_percentage",
              units: "count",
              data: [
                { date: "2026-09-03 08:00:00 -0400", qty: 0.22, source: "Renpho" }
              ]
            }
          ]
        }
      }
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(
      response.body.health.body_measurements.map((reading) => [reading.date, reading.value, reading.units, reading.source]),
      [
        ["2026-09-01 08:00:00 -0400", 1, "%", "Hume"],
        ["2026-09-01 08:05:00 -0400", 18.5, "%", "Hume"],
        ["2026-09-02 08:00:00 -0400", 18.5, "%", "Hume"],
        ["2026-09-02 08:05:00 -0400", 100, "%", "Hume"],
        ["2026-09-03 08:00:00 -0400", 22, "%", "Renpho"]
      ]
    );
    assert.equal(response.body.health.daily_metrics.length, 0);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("body measurements are read from top-level metrics and data.metrics", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-body-both-sources-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";
  const day = "2026-10-01";
  const scaleDate = "2026-10-02 08:00:00 -0400";

  try {
    const seeded = await request(handleRequest, {
      method: "POST",
      path: "/api/health/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        daily_metrics: [{ metric_id: day, date: day, steps: 9000, sleep_hours: 7.5 }]
      }
    });
    const original = seeded.body.health.daily_metrics.find((metric) => metric.date === day);

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        metrics: [
          { name: "body_mass", units: "lb", data: [{ date: scaleDate, qty: 170, source: "Scale" }] }
        ],
        data: {
          metrics: [
            {
              name: "body_mass",
              units: "lb",
              data: [
                { date: scaleDate, qty: 170, source: "Scale" },
                { date: "2026-10-03 08:00:00 -0400", qty: 172, source: "Hume" }
              ]
            },
            { name: "step_count", units: "count", data: [{ date: `${day} 12:00:00 -0400`, qty: 3000 }] },
            { name: "walking_step_length", units: "in", data: [{ date: `${day} 12:00:00 -0400`, qty: 28.5 }] }
          ]
        }
      }
    });
    assert.equal(imported.statusCode, 200);
    assert.deepEqual(imported.body.health.daily_metrics.find((metric) => metric.date === day), original);
    assert.equal(imported.body.health.daily_metrics.length, 1);
    assert.deepEqual(
      imported.body.health.body_measurements.map((reading) => [reading.date, reading.value, reading.source]),
      [
        [scaleDate, 170, "Scale"],
        ["2026-10-03 08:00:00 -0400", 172, "Hume"]
      ]
    );

    const corrected = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        metrics: [
          { name: "body_mass", units: "lb", data: [{ date: scaleDate, qty: 171, source: "Scale" }] }
        ]
      }
    });
    assert.deepEqual(corrected.body.health.daily_metrics.find((metric) => metric.date === day), original);
    const scale = corrected.body.health.body_measurements.find((reading) => reading.source === "Scale");
    const hume = corrected.body.health.body_measurements.find((reading) => reading.source === "Hume");
    assert.equal(scale.value, 171);
    assert.equal(scale.measurement_id, `body_mass|${scaleDate}|Scale`);
    assert.equal(hume.value, 172);
    assert.equal(corrected.body.health.body_measurements.length, 2);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health auto export imports nested data.workouts payloads", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-health-nested-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          workouts: [
            {
              id: "nested-workout-1",
              name: "Outdoor Run",
              startDate: "2026-06-30T10:00:00-04:00",
              duration: { qty: 1200, units: "sec" },
              distance: { qty: 2, units: "mi" }
            },
            {
              id: "nested-workout-2",
              name: "Other",
              startDate: "2026-06-30T12:00:00-04:00",
              duration: 1800
            }
          ]
        }
      }
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.health.actual_workouts.length, 2);
    assert.equal(response.body.health.actual_workouts[0].actual_id, "nested-workout-1");
    assert.equal(response.body.health.actual_workouts[0].duration_minutes, 20);
    assert.equal(response.body.health.actual_workouts[1].duration_minutes, 30);
    assert.equal(response.body.health.imports[0].normalized_actual_workouts, 2);

    const deleted = await request(handleRequest, {
      method: "DELETE",
      path: "/api/health/actuals/nested-workout-1",
      headers: { authorization: "Bearer test-token" }
    });
    assert.equal(deleted.statusCode, 200);
    assert.equal(deleted.body.health.actual_workouts.length, 1);
    assert.equal(deleted.body.health.actual_workouts[0].actual_id, "nested-workout-2");
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health imports accept Vercel pre-parsed request bodies", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-preparsed-body-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      preParsedBody: true,
      body: {
        workouts: [
          {
            id: "preparsed-workout-1",
            name: "Outdoor Run",
            startDate: "2026-06-30T10:00:00-04:00",
            duration: { qty: 600, units: "sec" },
            distance: { qty: 1, units: "mi" }
          }
        ]
      }
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.health.actual_workouts[0].actual_id, "preparsed-workout-1");
    assert.equal(response.body.health.actual_workouts[0].duration_minutes, 10);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health imports sanitize supplied route previews and short numeric durations", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-route-sanitize-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/import",
      headers: { authorization: "Bearer test-token" },
      body: {
        actual_workouts: [
          {
            id: "route-xss-1",
            name: "Outdoor Run",
            startDate: "2026-06-30T10:00:00-04:00",
            duration: 540,
            route_shape: {
              source_points: "<img src=x onerror=alert(1)>",
              points: [{ x: 0, y: 0 }, { x: 1, y: 1 }]
            },
            route_map: {
              source_points: "<script>alert(1)</script>",
              points: [{ lat: 42.1, lon: -71.1 }, { lat: 42.2, lon: -71.2 }]
            }
          }
        ]
      }
    });

    assert.equal(response.statusCode, 200);
    const actual = response.body.health.actual_workouts[0];
    assert.equal(actual.duration_minutes, 9);
    assert.equal(actual.route_shape.source_points, 2);
    assert.equal(actual.route_map.source_points, 2);
    assert.deepEqual(Object.keys(actual.route_shape.points[0]).sort(), ["x", "y"]);
    assert.deepEqual(Object.keys(actual.route_map.points[0]).sort(), ["lat", "lon"]);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("activity actual links can attach same-day unmatched workouts", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-actual-link-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const state = await request(handleRequest, { path: "/api/state" });
    const activity = state.body.active_plan.activities[0];

    await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          workouts: [
            {
              id: "actual-other-1",
              name: "Other",
              start: `${activity.date} 07:00:00 -0400`,
              end: `${activity.date} 07:30:00 -0400`,
              duration: 1800
            }
          ]
        }
      }
    });

    const linked = await request(handleRequest, {
      method: "POST",
      path: `/api/activities/${encodeURIComponent(activity.activity_id)}/actual-link`,
      headers: { authorization: "Bearer test-token" },
      body: { actual_id: "actual-other-1" }
    });

    const updatedActivity = linked.body.active_plan.activities.find((item) => item.activity_id === activity.activity_id);
    assert.equal(updatedActivity.actuals.length, 1);
    assert.equal(updatedActivity.actuals[0].actual_id, "actual-other-1");
    assert.equal(updatedActivity.actual_match_candidates[0].linked, true);
    assert.equal(updatedActivity.completion.completed, true);
    assert.equal(linked.body.streak.completed_dates.includes(activity.date), true);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("same-day functional strength actual automatically matches a lift workout", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-strength-match-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const activity = before.body.active_plan.activities.find((item) => item.type === "lift");

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "strength-actual-1",
            name: "Functional Strength Training",
            type: "strength",
            startDate: `${activity.date}T06:45:00-04:00`,
            duration: { qty: 1800, units: "sec" },
            averageHeartRate: { qty: 99, units: "count/min" }
          }
        ]
      }
    });
    assert.equal(imported.statusCode, 200);

    const updatedActivity = imported.body.active_plan.activities.find((item) => item.activity_id === activity.activity_id);
    assert.equal(updatedActivity.actuals.length, 1);
    assert.equal(updatedActivity.actuals[0].name, "Functional Strength Training");
    assert.equal(updatedActivity.actual_match_candidates[0].natural_match, true);
    assert.equal(updatedActivity.completion.completed, true);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("ambiguous same-day actual defaults to the first compatible workout and flags it", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-ambiguous-match-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const date = before.body.active_plan.activities[0].date;
    const updatedDay = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Lower Body Maintenance",
            type: "lift",
            required_or_optional: "required",
            target: { duration_minutes: 30 },
            subtasks: ["Squat 3x8"]
          },
          {
            title: "Upper Body Strength",
            type: "lift",
            required_or_optional: "optional",
            target: { duration_minutes: 25 },
            subtasks: ["Incline press 3x8"]
          }
        ]
      }
    });
    const firstActivity = updatedDay.body.active_plan.activities.find((item) => item.title === "Lower Body Maintenance");
    const secondActivity = updatedDay.body.active_plan.activities.find((item) => item.title === "Upper Body Strength");

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "ambiguous-strength-actual-1",
            name: "Functional Strength Training",
            type: "strength",
            startDate: `${date}T06:45:00-04:00`,
            duration: { qty: 1800, units: "sec" }
          }
        ]
      }
    });

    const updatedFirst = imported.body.active_plan.activities.find((item) => item.activity_id === firstActivity.activity_id);
    const updatedSecond = imported.body.active_plan.activities.find((item) => item.activity_id === secondActivity.activity_id);
    assert.equal(updatedFirst.actuals.length, 1);
    assert.equal(updatedFirst.actuals[0].actual_id, "ambiguous-strength-actual-1");
    assert.equal(updatedFirst.actuals[0].natural_match_multiple, true);
    assert.equal(updatedFirst.actuals[0].natural_match_compatible_count, 2);
    assert.equal(updatedFirst.actual_match_candidates[0].natural_match_multiple, true);
    assert.equal(updatedSecond.actuals.length, 0);
    assert.equal(updatedSecond.actual_match_candidates[0].natural_match, false);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("same-day Other actual automatically matches an other yard-work workout", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-other-match-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const date = before.body.active_plan.activities[0].date;
    const updatedDay = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Outside Work / Yard Work",
            type: "other",
            required_or_optional: "required",
            target: { duration_minutes: 40 }
          }
        ]
      }
    });
    const activity = updatedDay.body.active_plan.activities.find((item) => item.date === date);

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "other-actual-1",
            name: "Other",
            type: "other",
            startDate: `${date}T07:15:00-04:00`,
            duration: { qty: 2400, units: "sec" }
          }
        ]
      }
    });

    const updatedActivity = imported.body.active_plan.activities.find((item) => item.activity_id === activity.activity_id);
    assert.equal(updatedActivity.actuals.length, 1);
    assert.equal(updatedActivity.actuals[0].actual_id, "other-actual-1");
    assert.equal(updatedActivity.actual_match_candidates[0].natural_match, true);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("same-day Hiking actual automatically matches a weighted vest workout", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-ruck-match-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const date = before.body.active_plan.activities[0].date;
    const updatedDay = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Weighted Vest Ruck",
            type: "weighted_vest",
            required_or_optional: "required",
            equipment: ["weighted vest"],
            target: { duration_minutes: 35 }
          }
        ]
      }
    });
    const activity = updatedDay.body.active_plan.activities.find((item) => item.date === date);

    const imported = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "hiking-actual-1",
            name: "Hiking",
            type: "hiking",
            startDate: `${date}T06:30:00-04:00`,
            duration: { qty: 2100, units: "sec" }
          }
        ]
      }
    });

    const updatedActivity = imported.body.active_plan.activities.find((item) => item.activity_id === activity.activity_id);
    assert.equal(updatedActivity.actuals.length, 1);
    assert.equal(updatedActivity.actuals[0].actual_id, "hiking-actual-1");
    assert.equal(updatedActivity.actual_match_candidates[0].natural_match, true);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("applying an incompatible Hiking actual creates a weighted vest activity and can clear a wrong completion", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-apply-actual-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const date = before.body.active_plan.activities[0].date;
    const updatedDay = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Upper Body + Arms",
            type: "lift",
            required_or_optional: "required",
            target: { duration_minutes: 50 },
            subtasks: ["Dumbbell curl 3x10"]
          }
        ]
      }
    });
    const lift = updatedDay.body.active_plan.activities.find((item) => item.title === "Upper Body + Arms");

    await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(lift.activity_id)}`,
      headers: { authorization: "Bearer test-token" },
      body: { completed: true, logged_date: date }
    });

    await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        workouts: [
          {
            id: "vest-walk-actual-1",
            name: "Hiking",
            type: "hiking",
            startDate: `${date}T08:00:00-04:00`,
            duration: { qty: 1830, units: "sec" },
            distance: { qty: 1.43, units: "mi" },
            averageHeartRate: { qty: 106, units: "count/min" }
          }
        ]
      }
    });

    const applied = await request(handleRequest, {
      method: "POST",
      path: "/api/health/actuals/vest-walk-actual-1/apply",
      headers: { authorization: "Bearer test-token" },
      body: {
        title: "Weighted Vest Dog Walk",
        clear_activity_id: lift.activity_id
      }
    });

    assert.equal(applied.statusCode, 200);
    const updatedLift = applied.body.active_plan.activities.find((item) => item.activity_id === lift.activity_id);
    const ruck = applied.body.active_plan.activities.find((item) => item.title === "Weighted Vest Dog Walk");
    assert.equal(updatedLift.completion.completed, false);
    assert.ok(ruck);
    assert.equal(ruck.type, "weighted_vest");
    assert.equal(ruck.actuals.length, 1);
    assert.equal(ruck.actuals[0].actual_id, "vest-walk-actual-1");
    assert.equal(applied.body.actual_links["vest-walk-actual-1"], ruck.activity_id);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("owner session cookie authorizes dashboard writes without a bearer API token", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  const previousOwnerPassword = process.env.COACH_LOOP_OAUTH_PASSWORD;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-session-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";
  process.env.COACH_LOOP_OAUTH_PASSWORD = "owner-password";

  try {
    const state = await request(handleRequest, { path: "/api/state" });
    const activity = state.body.active_plan.activities[0];

    const locked = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(activity.activity_id)}`,
      headers: { authorization: "" },
      body: { completed: true }
    });
    assert.equal(locked.statusCode, 401);

    const failedLogin = await request(handleRequest, {
      method: "POST",
      path: "/api/session/login",
      body: { password: "wrong-password" }
    });
    assert.equal(failedLogin.statusCode, 401);

    const login = await request(handleRequest, {
      method: "POST",
      path: "/api/session/login",
      body: { password: "owner-password" }
    });
    assert.equal(login.statusCode, 200);
    assert.equal(login.body.authenticated, true);
    assert.match(login.headers["set-cookie"], /coach_loop_session=/);
    assert.match(login.headers["set-cookie"], /Max-Age=31536000/);
    assert.doesNotMatch(login.headers["set-cookie"], /test-token/);

    const cookie = login.headers["set-cookie"].split(";")[0];
    const session = await request(handleRequest, {
      path: "/api/session",
      headers: { cookie }
    });
    assert.equal(session.body.authenticated, true);
    assert.equal(session.body.method, "owner_session");

    const updated = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(activity.activity_id)}`,
      headers: { cookie },
      body: { completed: true }
    });
    assert.equal(updated.statusCode, 200);
    const updatedActivity = updated.body.active_plan.activities.find((item) => item.activity_id === activity.activity_id);
    assert.equal(updatedActivity.completion.completed, true);
    assert.ok(updated.body.revision > state.body.revision);
    assert.equal(updated.body.audit_events.at(-1).action, "activity.mark");

    const backups = await request(handleRequest, {
      path: "/api/backups",
      headers: { cookie }
    });
    assert.equal(backups.statusCode, 200);
    assert.ok(backups.body.backups.length >= 1);
    assert.equal(backups.body.backups[0].reason, "auto-write");

    const manualBackup = await request(handleRequest, {
      method: "POST",
      path: "/api/backups",
      headers: { cookie }
    });
    assert.equal(manualBackup.statusCode, 201);
    assert.equal(manualBackup.body.backup.reason, "manual");
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
    if (previousOwnerPassword === undefined) delete process.env.COACH_LOOP_OAUTH_PASSWORD;
    else process.env.COACH_LOOP_OAUTH_PASSWORD = previousOwnerPassword;
  }
});

test("owner session login rate limits repeated failed attempts", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  const previousOwnerPassword = process.env.COACH_LOOP_OAUTH_PASSWORD;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-rate-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";
  process.env.COACH_LOOP_OAUTH_PASSWORD = "owner-password";

  try {
    for (let index = 0; index < 8; index += 1) {
      const failed = await request(handleRequest, {
        method: "POST",
        path: "/api/session/login",
        body: { password: `wrong-${index}` }
      });
      assert.equal(failed.statusCode, 401);
    }

    const limited = await request(handleRequest, {
      method: "POST",
      path: "/api/session/login",
      body: { password: "wrong-again" }
    });
    assert.equal(limited.statusCode, 429);
    assert.ok(limited.headers["retry-after"]);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
    if (previousOwnerPassword === undefined) delete process.env.COACH_LOOP_OAUTH_PASSWORD;
    else process.env.COACH_LOOP_OAUTH_PASSWORD = previousOwnerPassword;
  }
});

test("day plan replacement clears stale actual links for removed activities", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-stale-link-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const activity = before.body.active_plan.activities[0];

    await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          workouts: [
            {
              id: "linked-actual-1",
              name: "Other",
              start: `${activity.date} 07:00:00 -0400`,
              duration: 1800
            }
          ]
        }
      }
    });

    const linked = await request(handleRequest, {
      method: "POST",
      path: `/api/activities/${encodeURIComponent(activity.activity_id)}/actual-link`,
      headers: { authorization: "Bearer test-token" },
      body: { actual_id: "linked-actual-1" }
    });
    assert.equal(linked.body.actual_links["linked-actual-1"], activity.activity_id);

    const replaced = await request(handleRequest, {
      method: "PUT",
      path: `/api/plans/current/days/${activity.date}`,
      headers: { authorization: "Bearer test-token" },
      body: {
        activities: [
          {
            title: "Replacement Session",
            type: "strength",
            required_or_optional: "required",
            subtasks: ["Goblet squat 3x10"]
          }
        ]
      }
    });

    assert.equal(replaced.statusCode, 200);
    assert.equal(replaced.body.actual_links["linked-actual-1"], undefined);
    assert.equal(replaced.body.audit_events.at(-1).action, "plan.day.update");
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health raw debug capture is write-token protected", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-raw-debug-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const unauthenticated = await request(handleRequest, {
      path: "/api/health/raw-debug",
      headers: { authorization: "" }
    });
    assert.equal(unauthenticated.statusCode, 401);

    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export?debug_raw=1",
      headers: { authorization: "Bearer test-token" },
      body: { data: { workouts: [] } }
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.health.raw_debug.payload.data.workouts.length, 0);

    const raw = await request(handleRequest, {
      path: "/api/health/raw-debug",
      headers: { authorization: "Bearer test-token" }
    });
    assert.equal(raw.body.payload.data.workouts.length, 0);

    const sampleResponse = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export?debug_raw=sample",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          workouts: [
            {
              id: "sample-workout",
              name: "Outdoor Run",
              route: [
                { latitude: 42.1, longitude: -71.1, timestamp: "2026-06-30 08:00:00 -0400" },
                { latitude: 42.2, longitude: -71.2, timestamp: "2026-06-30 08:01:00 -0400" }
              ],
              heartRateData: [{ qty: 145, units: "count/min" }]
            }
          ]
        }
      }
    });
    assert.equal(sampleResponse.statusCode, 200);
    assert.equal(sampleResponse.body.health.raw_debug.mode, "sample");
    assert.equal(sampleResponse.body.health.raw_debug.payload.data.workouts.length, 1);
    assert.equal(sampleResponse.body.health.raw_debug.payload.data.workouts.first.route.length, 2);
    assert.equal(sampleResponse.body.health.raw_debug.payload.data.workouts.first.route.first.latitude, "[redacted]");
    assert.equal(sampleResponse.body.health.raw_debug.payload.data.workouts.first.heartRateData.first.qty, 145);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("health auto export computes mile splits from route points", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-splits-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";

  try {
    const response = await request(handleRequest, {
      method: "POST",
      path: "/api/health/auto-export",
      headers: { authorization: "Bearer test-token" },
      body: {
        data: {
          workouts: [
            {
              id: "split-workout-1",
              name: "Outdoor Run",
              start: "2026-06-30 08:00:00 -0400",
              end: "2026-06-30 08:20:00 -0400",
              duration: 1200,
              distance: { qty: 2, units: "mi" },
              route: [
                { latitude: 0, longitude: 0, timestamp: "2026-06-30 08:00:00 -0400" },
                { latitude: 0, longitude: 0.015, timestamp: "2026-06-30 08:10:00 -0400" },
                { latitude: 0, longitude: 0.03, timestamp: "2026-06-30 08:20:00 -0400" }
              ]
            }
          ]
        }
      }
    });

    assert.equal(response.statusCode, 200);
    const workout = response.body.health.actual_workouts[0];
    assert.ok(workout.splits.length >= 2);
    assert.equal(workout.splits[0].split, 1);
    assert.equal(workout.splits[0].distance_miles, 1);
    assert.ok(workout.splits[0].duration_seconds > 500);
    assert.equal(workout.route_point_count, 3);
    assert.equal(workout.route_shape.source_points, 3);
    assert.equal(workout.route_shape.points.length, 3);
    assert.deepEqual(Object.keys(workout.route_shape.points[0]).sort(), ["x", "y"]);
    assert.equal(workout.route_map.source_points, 3);
    assert.equal(workout.route_map.points.length, 3);
    assert.deepEqual(Object.keys(workout.route_map.points[0]).sort(), ["lat", "lon"]);
    assert.equal(workout.route_map.bounds.min_lat, 0);
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});

test("createCoachSummary includes completion and feedback context", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const activity = store.plans[0].activities[0];
  store.completions[activity.activity_id] = { completed: true, subtasks: {}, completed_at: "2026-06-19T12:00:00.000Z" };
  store.feedback[activity.activity_id] = { difficulty: 7, energy: 4, soreness: 2, back_pain: 1, notes: "Felt good" };
  store.coach_notes = "Prefer simple run prescriptions by distance.";
  store.coach_memories = [{
    memory_id: "memory-workout-tone",
    key: "workout-tone",
    kind: "preference",
    category: "communication",
    text: "Keep workout instructions concise.",
    created_at: "2026-06-19T12:00:00.000Z",
    updated_at: "2026-06-19T12:00:00.000Z"
  }];

  const summary = createCoachSummary(store);

  assert.equal(summary.adherence.completed_required, 1);
  assert.equal(summary.coach_notes, "Prefer simple run prescriptions by distance.");
  assert.equal(summary.coach_memories[0].key, "workout-tone");
  assert.ok(summary.gear.length > 0);
  assert.match(summary.summary_text, /Available gear:/);
  assert.match(summary.summary_text, /Prefer simple run prescriptions by distance/);
  assert.match(summary.summary_text, /Keep workout instructions concise/);
  assert.match(summary.summary_text, /Felt good/);
  assert.equal(summary.planned_activities[0].feedback.difficulty, 7);
});

test("createCoachSummary includes logged exercise volume", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const activity = store.plans[0].activities.find((item) => item.subtasks.length);
  const exercise = activity.subtasks[0];
  store.exercise_logs = {
    [activity.activity_id]: {
      [exercise.subtask_id]: {
        exercise_id: exercise.subtask_id,
        title: exercise.title,
        weight_lbs: 45,
        sets: 3,
        reps: 10,
        total_weight_lbs: 1350
      }
    }
  };

  const summary = createCoachSummary(store);
  const loggedActivity = summary.planned_activities.find((item) => item.activity_id === activity.activity_id);

  assert.equal(loggedActivity.exercise_logs[exercise.subtask_id].total_weight_lbs, 1350);
  assert.match(summary.summary_text, /total weight moved 1350 lb/);
  assert.match(summary.summary_text, /45 lb x 3 x 10 = 1350 lb/);
});

test("createCoachSummary labels sided exercise reps as per side", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const activity = store.plans[0].activities.find((item) => item.subtasks.some((subtask) => /bird dog/i.test(subtask.title)));
  const exercise = activity.subtasks.find((subtask) => /bird dog/i.test(subtask.title));
  store.exercise_logs = {
    [activity.activity_id]: {
      [exercise.subtask_id]: {
        exercise_id: exercise.subtask_id,
        title: "Bird dog",
        weight_basis: "per_side",
        weight_lbs: 0,
        sets: 2,
        reps: 6,
        total_weight_lbs: 0
      }
    }
  };
  store.exercise_logs[activity.activity_id][exercise.subtask_id].weight_lbs = 10;
  store.exercise_logs[activity.activity_id][exercise.subtask_id].total_weight_lbs = 240;

  const summary = createCoachSummary(store);
  assert.match(summary.summary_text, /10 lb\/side x 2 x 6 reps\/side x 2 sides = 240 lb/);
});

test("createCoachSummary labels hammer curl and lateral raise reps as per arm", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const activity = store.plans[0].activities.find((item) => item.subtasks.some((subtask) => /hammer curl/i.test(subtask.title)));
  const hammer = activity.subtasks.find((subtask) => /hammer curl/i.test(subtask.title));
  const lateral = activity.subtasks.find((subtask) => /lateral raise/i.test(subtask.title));
  store.exercise_logs = {
    [activity.activity_id]: {
      [hammer.subtask_id]: {
        exercise_id: hammer.subtask_id,
        title: "Hammer curl",
        weight_basis: "per_side",
        weight_lbs: 17.5,
        sets: 2,
        reps: 12,
        total_weight_lbs: 840
      },
      [lateral.subtask_id]: {
        exercise_id: lateral.subtask_id,
        title: "Lateral raise",
        weight_basis: "per_side",
        weight_lbs: 10,
        sets: 2,
        reps: 15,
        total_weight_lbs: 600
      }
    }
  };

  const summary = createCoachSummary(store);
  assert.match(summary.summary_text, /17\.5 lb\/side x 2 x 12 reps\/arm x 2 sides = 840 lb/);
  assert.match(summary.summary_text, /10 lb\/side x 2 x 15 reps\/arm x 2 sides = 600 lb/);
});

test("createStreak uses logged dates instead of planned dates", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const [first, second] = store.plans[0].activities;
  store.completions[first.activity_id] = {
    completed: true,
    logged_date: "2026-06-18",
    completed_at: "2026-06-20T12:00:00.000Z",
    subtasks: {}
  };
  store.completions[second.activity_id] = {
    completed: true,
    logged_date: "2026-06-19",
    completed_at: "2026-06-20T12:00:00.000Z",
    subtasks: {}
  };

  const streak = createStreak(store, new Date("2026-06-19T12:00:00"));

  assert.equal(streak.current_streak_days, 2);
  assert.deepEqual(streak.completed_dates, ["2026-06-18", "2026-06-19"]);
});

test("full deload dates are excused from adherence and required-miss streaks", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  const missedActivity = store.plans[0].activities.find((activity) => (
    activity.required_or_optional === "required" && activity.date < "2026-06-19"
  ));
  const baseline = createStreak(store, new Date("2026-06-19T12:00:00"));
  store.planning_periods = [{
    period_id: "period-one-day-deload",
    title: "Purposeful deload",
    start_date: missedActivity.date,
    end_date: missedActivity.date,
    reason: "planned_deload",
    training_load: "full_deload",
    notes: "Recovery day"
  }];

  const streak = createStreak(store, new Date("2026-06-19T12:00:00"));
  const summary = createCoachSummary(store);
  const excusedActivity = summary.planned_activities.find((activity) => activity.activity_id === missedActivity.activity_id);

  assert.equal(streak.missed_required_count, baseline.missed_required_count - 1);
  assert.equal(excusedActivity.excused_by_planning_period, true);
  assert.equal(summary.adherence.total_required, store.plans[0].activities.filter((activity) => activity.required_or_optional === "required").length - 1);
  assert.match(summary.summary_text, /excused by planned full deload/);
});

test("createStreak credits imported actuals for required activities outside the active plan", () => {
  const store = createDefaultState(new Date("2026-06-30T12:00:00"));
  const oldPlan = store.plans[0];
  const nextPlan = buildDefaultPlan(new Date("2026-07-06T12:00:00"));
  store.plans.push(nextPlan);
  store.active_plan_id = nextPlan.plan_id;

  oldPlan.activities
    .filter((activity) => activity.required_or_optional === "required" && activity.date < "2026-07-02" && activity.date !== "2026-06-30")
    .forEach((activity) => {
      store.completions[activity.activity_id] = {
        completed: true,
        completed_at: `${activity.date}T12:00:00.000Z`,
        logged_date: activity.date,
        subtasks: {}
      };
    });

  store.health.actual_workouts.push({
    actual_id: "june-30-run",
    date: "2026-06-30",
    name: "Outdoor Run",
    type: "run",
    duration_minutes: 36.9,
    distance_miles: 3.11,
    average_heart_rate: 144
  });

  const streak = createStreak(store, new Date("2026-07-02T12:00:00"));
  assert.equal(streak.latest_missed_required_date, null);
  assert.equal(streak.missed_required_count, 0);
  assert.ok(streak.completed_dates.includes("2026-06-30"));
});

test("createStreak reports days and weeks without a required miss", () => {
  const store = createDefaultState(new Date("2026-06-19T12:00:00"));
  store.plans[0].activities
    .filter((activity) => activity.required_or_optional === "required" && activity.date < "2026-06-19")
    .forEach((activity) => {
      store.completions[activity.activity_id] = {
        completed: true,
        logged_date: activity.date,
        completed_at: `${activity.date}T12:00:00.000Z`,
        subtasks: {}
      };
    });

  const clean = createStreak(store, new Date("2026-06-19T12:00:00"));
  assert.equal(clean.missed_required_count, 0);
  assert.equal(clean.days_without_miss, 4);
  assert.equal(clean.weeks_without_miss, 1);
  assert.equal(clean.current_week_on_track, true);

  const missedStore = createDefaultState(new Date("2026-06-19T12:00:00"));
  const monday = missedStore.plans[0].activities.find((activity) => activity.date === "2026-06-16" && activity.required_or_optional === "required");
  missedStore.plans[0].activities
    .filter((activity) => activity.required_or_optional === "required" && activity.date < "2026-06-19" && activity.activity_id !== monday.activity_id)
    .forEach((activity) => {
      missedStore.completions[activity.activity_id] = {
        completed: true,
        logged_date: activity.date,
        completed_at: `${activity.date}T12:00:00.000Z`,
        subtasks: {}
      };
    });

  const broken = createStreak(missedStore, new Date("2026-06-19T12:00:00"));
  assert.equal(broken.latest_missed_required_date, "2026-06-16");
  assert.equal(broken.days_without_miss, 3);
  assert.equal(broken.weeks_without_miss, 0);
  assert.equal(broken.current_week_on_track, false);
  assert.equal(broken.breaking_miss.date, "2026-06-16");
  assert.equal(broken.breaking_miss.title, monday.title);
  assert.equal(clean.breaking_miss, null);
});

function streakReferenceStore({ activities, actuals = [], completions = {}, plans = null }) {
  return {
    plans: plans || [{
      plan_id: "plan-streak",
      week_start_date: "2026-11-09",
      activities
    }],
    completions,
    planning_periods: [],
    health: { actual_workouts: actuals },
    feedback: {}
  };
}

test("a same-day health actual of at least 20 minutes does not break the required-miss streak", () => {
  const reference = new Date("2026-11-18T12:00:00");
  const lightArms = {
    activity_id: "act-2026-11-15-light-arms-pulling-atg",
    date: "2026-11-15",
    title: "Light arms",
    type: "lift",
    required_or_optional: "required",
    subtasks: []
  };
  const laterRun = {
    activity_id: "act-2026-11-16-easy-run",
    date: "2026-11-16",
    title: "Easy run",
    type: "run",
    required_or_optional: "required",
    subtasks: []
  };
  const plans = [
    { plan_id: "plan-2026-11-09", week_start_date: "2026-11-09", activities: [lightArms] },
    { plan_id: "plan-2026-11-16", week_start_date: "2026-11-16", activities: [laterRun] }
  ];
  const completions = {
    [laterRun.activity_id]: {
      completed: true,
      logged_date: laterRun.date,
      completed_at: "2026-11-16T12:00:00.000Z",
      subtasks: {}
    }
  };
  const actual = {
    actual_id: "nov-15-other",
    date: "2026-11-15",
    start_date: "2026-11-15T18:00:00",
    name: "Other",
    type: "other",
    duration_minutes: 43.5,
    source: "health_auto_export"
  };

  const excused = createStreak(streakReferenceStore({ plans, actuals: [actual], completions }), reference);
  assert.equal(excused.weeks_without_miss, 2);
  assert.equal(excused.missed_required_count, 0);
  assert.equal(excused.latest_missed_required_date, null);
  assert.equal(excused.breaking_miss, null);
  assert.equal(excused.completed_dates.includes("2026-11-15"), false);
  assert.equal(completions[lightArms.activity_id], undefined);

  const boundary = createStreak(streakReferenceStore({
    plans,
    completions,
    actuals: [{ ...actual, actual_id: "nov-15-boundary", duration_minutes: 20 }]
  }), reference);
  assert.equal(boundary.weeks_without_miss, 2);
  assert.equal(boundary.breaking_miss, null);

  const justUnder = createStreak(streakReferenceStore({
    plans,
    completions,
    actuals: [{ ...actual, actual_id: "nov-15-short", duration_minutes: 19.9 }]
  }), reference);
  assert.equal(justUnder.weeks_without_miss, 1);
  assert.deepEqual(justUnder.breaking_miss, { date: "2026-11-15", title: "Light arms" });
});

test("a late-night UTC health workout excuses the America/New_York day, including every required activity that day", () => {
  const reference = new Date("2026-11-18T12:00:00");
  const lateNight = {
    actual_id: "late-utc",
    date: "2026-11-16",
    start_date: "2026-11-16T02:30:00Z",
    name: "Other",
    type: "other",
    duration_minutes: 30,
    source: "health_auto_export"
  };
  const offsetForm = { ...lateNight, actual_id: "late-offset", start_date: "2026-11-15T21:30:00-05:00" };
  const plans = [
    {
      plan_id: "plan-2026-11-09",
      week_start_date: "2026-11-09",
      activities: [
        {
          activity_id: "act-2026-11-15-light-arms",
          date: "2026-11-15",
          title: "Light arms",
          type: "lift",
          required_or_optional: "required",
          subtasks: []
        },
        {
          activity_id: "act-2026-11-15-pulling",
          date: "2026-11-15",
          title: "Pulling",
          type: "lift",
          required_or_optional: "required",
          subtasks: []
        }
      ]
    },
    {
      plan_id: "plan-2026-11-16",
      week_start_date: "2026-11-16",
      activities: [{
        activity_id: "act-2026-11-16-easy-run",
        date: "2026-11-16",
        title: "Easy run",
        type: "run",
        required_or_optional: "required",
        subtasks: []
      }]
    }
  ];

  for (const actual of [lateNight, offsetForm]) {
    const streak = createStreak(streakReferenceStore({ plans, actuals: [actual] }), reference);
    assert.equal(streak.missed_required_count, 1, actual.start_date);
    assert.deepEqual(streak.breaking_miss, { date: "2026-11-16", title: "Easy run" }, actual.start_date);
    assert.equal(streak.completed_dates.includes("2026-11-15"), false);
    assert.equal(streak.completed_dates.includes("2026-11-16"), false);
  }
});

test("an incomplete required activity still breaks the streak without a qualifying same-day health actual", () => {
  const reference = new Date("2026-11-18T12:00:00");
  const lightArms = {
    activity_id: "act-2026-11-08-light-arms",
    date: "2026-11-08",
    title: "Light arms",
    type: "lift",
    required_or_optional: "required",
    subtasks: []
  };
  const plans = [
    {
      plan_id: "plan-2026-10-26",
      week_start_date: "2026-10-26",
      activities: [{
        activity_id: "act-2026-10-26-easy-run",
        date: "2026-10-26",
        title: "Easy run",
        type: "run",
        required_or_optional: "required",
        subtasks: []
      }]
    },
    { plan_id: "plan-2026-11-02", week_start_date: "2026-11-02", activities: [lightArms] },
    {
      plan_id: "plan-2026-11-09",
      week_start_date: "2026-11-09",
      activities: [{
        activity_id: "act-2026-11-10-easy-run",
        date: "2026-11-10",
        title: "Easy run",
        type: "run",
        required_or_optional: "required",
        subtasks: []
      }]
    },
    {
      plan_id: "plan-2026-11-16",
      week_start_date: "2026-11-16",
      activities: [{
        activity_id: "act-2026-11-16-easy-run",
        date: "2026-11-16",
        title: "Easy run",
        type: "run",
        required_or_optional: "required",
        subtasks: []
      }]
    }
  ];
  const completions = {
    "act-2026-10-26-easy-run": { completed: true, logged_date: "2026-10-26", completed_at: "2026-10-26T12:00:00.000Z", subtasks: {} },
    "act-2026-11-10-easy-run": { completed: true, logged_date: "2026-11-10", completed_at: "2026-11-10T12:00:00.000Z", subtasks: {} },
    "act-2026-11-16-easy-run": { completed: true, logged_date: "2026-11-16", completed_at: "2026-11-16T12:00:00.000Z", subtasks: {} }
  };
  const broken = createStreak(streakReferenceStore({ plans, completions }), reference);
  assert.equal(broken.weeks_without_miss, 2);
  assert.equal(broken.missed_required_count, 1);
  assert.deepEqual(broken.breaking_miss, { date: "2026-11-08", title: "Light arms" });

  const otherDay = createStreak(streakReferenceStore({
    plans,
    completions,
    actuals: [{
      actual_id: "nov-7-other",
      date: "2026-11-07",
      name: "Other",
      type: "other",
      duration_minutes: 43.5
    }]
  }), reference);
  assert.deepEqual(otherDay.breaking_miss, { date: "2026-11-08", title: "Light arms" });

  const splitShort = createStreak(streakReferenceStore({
    plans: [
      {
        plan_id: "plan-2026-11-09",
        week_start_date: "2026-11-09",
        activities: [{ ...lightArms, date: "2026-11-15", activity_id: "act-2026-11-15-light-arms-pulling-atg" }]
      },
      plans.find((plan) => plan.plan_id === "plan-2026-11-16")
    ],
    completions,
    actuals: [
      { actual_id: "short-a", date: "2026-11-15", type: "other", duration_minutes: 10 },
      { actual_id: "short-b", date: "2026-11-15", type: "walk", duration_minutes: 15 }
    ]
  }), reference);
  assert.equal(splitShort.breaking_miss.date, "2026-11-15");
  assert.equal(splitShort.breaking_miss.title, "Light arms");
  assert.equal(splitShort.weeks_without_miss, 1);

  const optionalStore = streakReferenceStore({ plans, completions });
  optionalStore.plans = optionalStore.plans.map((plan) => ({
    ...plan,
    activities: plan.activities.map((activity) => activity.activity_id === lightArms.activity_id
      ? { ...activity, required_or_optional: "optional" }
      : activity)
  }));
  const continued = createStreak(optionalStore, reference);
  assert.equal(continued.breaking_miss, null);
  assert.equal(continued.missed_required_count, 0);
  assert.equal(continued.weeks_without_miss, 3);
  assert.equal(optionalStore.completions[lightArms.activity_id], undefined);
});

test("set activity requirement changes one past-week activity and the streak stops breaking", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const previousApiToken = process.env.COACH_LOOP_API_TOKEN;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-requirement-test-`);
  process.env.COACH_LOOP_API_TOKEN = "test-token";
  const headers = { authorization: "Bearer test-token" };

  try {
    const before = await request(handleRequest, { path: "/api/state" });
    const activeWeek = before.body.active_plan.week_start_date;
    const pastActivity = {
      activity_id: "act-past-light-arms",
      date: "2020-01-08",
      title: "Light arms",
      type: "other",
      required_or_optional: "required",
      target: { notes: "Keep this note" },
      subtasks: []
    };
    const pastNeighbor = {
      activity_id: "act-past-walk",
      date: "2020-01-06",
      title: "Easy walk",
      type: "other",
      required_or_optional: "required",
      subtasks: []
    };

    const pastImport = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers,
      body: {
        week_start_date: "2020-01-06",
        goals: ["Past week"],
        activities: [pastNeighbor, pastActivity]
      }
    });
    assert.equal(pastImport.statusCode, 201);

    const currentImport = await request(handleRequest, {
      method: "POST",
      path: "/api/plans/import",
      headers,
      body: {
        week_start_date: activeWeek,
        goals: ["Active week"],
        activities: [{
          activity_id: "act-active-week-run",
          date: activeWeek,
          title: "Easy run",
          type: "run",
          required_or_optional: "required",
          subtasks: []
        }]
      }
    });
    assert.equal(currentImport.statusCode, 201);

    const dayUpdate = await request(handleRequest, {
      method: "PUT",
      path: "/api/plans/current/days/2020-01-08",
      headers,
      body: {
        activities: [{
          activity_id: pastActivity.activity_id,
          title: "Should not replace",
          type: "other",
          required_or_optional: "optional",
          subtasks: []
        }]
      }
    });
    assert.equal(dayUpdate.statusCode, 400);

    const loaded = await request(handleRequest, { path: "/api/state" });
    const requiredIds = loaded.body.plans.flatMap((plan) => plan.activities)
      .filter((activity) => activity.required_or_optional === "required" && activity.activity_id !== pastActivity.activity_id)
      .map((activity) => activity.activity_id);
    for (const activityId of requiredIds) {
      const marked = await request(handleRequest, {
        method: "PATCH",
        path: `/api/activities/${encodeURIComponent(activityId)}`,
        headers,
        body: { completed: true }
      });
      assert.equal(marked.statusCode, 200);
    }

    const broken = await request(handleRequest, { path: "/api/state" });
    const brokenStreak = createStreak(broken.body, new Date("2099-01-01T12:00:00"));
    assert.deepEqual(brokenStreak.breaking_miss, { date: "2020-01-08", title: "Light arms" });

    const updated = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(pastActivity.activity_id)}/requirement`,
      headers,
      body: { required_or_optional: "optional" }
    });
    assert.equal(updated.statusCode, 200);
    const savedPast = updated.body.plans
      .flatMap((plan) => plan.activities)
      .find((activity) => activity.activity_id === pastActivity.activity_id);
    const savedNeighbor = updated.body.plans
      .flatMap((plan) => plan.activities)
      .find((activity) => activity.activity_id === pastNeighbor.activity_id);
    assert.equal(savedPast.required_or_optional, "optional");
    assert.equal(savedPast.title, "Light arms");
    assert.equal(savedPast.date, "2020-01-08");
    assert.equal(savedPast.target.notes, "Keep this note");
    assert.equal(savedNeighbor.required_or_optional, "required");
    assert.equal(savedNeighbor.title, "Easy walk");
    assert.notEqual(updated.body.completions?.[pastActivity.activity_id]?.completed, true);
    assert.equal(updated.body.active_plan.activities.some((activity) => activity.activity_id === pastActivity.activity_id), false);

    const reread = await request(handleRequest, { path: "/api/state" });
    const persisted = reread.body.plans
      .flatMap((plan) => plan.activities)
      .find((activity) => activity.activity_id === pastActivity.activity_id);
    assert.equal(persisted.required_or_optional, "optional");
    const continued = createStreak(reread.body, new Date("2099-01-01T12:00:00"));
    assert.equal(continued.breaking_miss, null);
    assert.equal(continued.missed_required_count, 0);
    assert.ok(continued.weeks_without_miss > brokenStreak.weeks_without_miss);

    const unchanged = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(pastActivity.activity_id)}/requirement`,
      headers,
      body: { required_or_optional: "optional" }
    });
    assert.equal(unchanged.statusCode, 200);
    assert.equal(unchanged.body.revision, reread.body.revision);
    assert.equal(unchanged.body.audit_events.length, reread.body.audit_events.length);
    const afterNoop = await request(handleRequest, { path: "/api/state" });
    assert.equal(afterNoop.body.revision, reread.body.revision);
    assert.equal(afterNoop.body.audit_events.length, reread.body.audit_events.length);

    const week = await request(handleRequest, {
      path: "/api/plans/weeks/2020-01-08",
      headers
    });
    assert.equal(week.statusCode, 200);
    assert.equal(week.body.week_start_date, "2020-01-06");
    const weekActivities = week.body.activities.map((activity) => ({
      activity_id: activity.activity_id,
      date: activity.date,
      title: activity.title,
      required_or_optional: activity.required_or_optional,
      completed: activity.completion.completed
    }));
    assert.deepEqual(weekActivities, [
      {
        activity_id: "act-past-walk",
        date: "2020-01-06",
        title: "Easy walk",
        required_or_optional: "required",
        completed: true
      },
      {
        activity_id: "act-past-light-arms",
        date: "2020-01-08",
        title: "Light arms",
        required_or_optional: "optional",
        completed: false
      }
    ]);

    const missingWeek = await request(handleRequest, {
      path: "/api/plans/weeks/1999-06-01",
      headers
    });
    assert.equal(missingWeek.statusCode, 404);
    assert.match(missingWeek.body.error, /No plan week/);

    for (const date of ["2026-02-30", "2026-02-29", "2026-13-01", "nope", "2026-2-30"]) {
      const impossible = await request(handleRequest, {
        path: `/api/plans/weeks/${date}`,
        headers
      });
      assert.equal(impossible.statusCode, 400, date);
      assert.match(impossible.body.error, /YYYY-MM-DD/);
    }
    const leapDay = await request(handleRequest, {
      path: "/api/plans/weeks/2024-02-29",
      headers
    });
    assert.equal(leapDay.statusCode, 404);

    const noToken = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(pastActivity.activity_id)}/requirement`,
      headers: { authorization: "" },
      body: { required_or_optional: "required" }
    });
    assert.equal(noToken.statusCode, 401);
    const badToken = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(pastActivity.activity_id)}/requirement`,
      headers: { authorization: "Bearer wrong-token" },
      body: { required_or_optional: "required" }
    });
    assert.equal(badToken.statusCode, 401);
    const weekNoToken = await request(handleRequest, {
      path: "/api/plans/weeks/2020-01-08",
      headers: { authorization: "" }
    });
    assert.equal(weekNoToken.statusCode, 401);

    const unknown = await request(handleRequest, {
      method: "PATCH",
      path: "/api/activities/missing-activity/requirement",
      headers,
      body: { required_or_optional: "optional" }
    });
    assert.equal(unknown.statusCode, 404);
    assert.match(unknown.body.error, /Activity not found/);

    const invalid = await request(handleRequest, {
      method: "PATCH",
      path: `/api/activities/${encodeURIComponent(pastActivity.activity_id)}/requirement`,
      headers,
      body: { required_or_optional: "sometimes" }
    });
    assert.equal(invalid.statusCode, 400);
    assert.match(invalid.body.error, /required or optional/);
    const afterInvalid = await request(handleRequest, { path: "/api/state" });
    assert.equal(afterInvalid.body.plans
      .flatMap((plan) => plan.activities)
      .find((activity) => activity.activity_id === pastActivity.activity_id).required_or_optional, "optional");
  } finally {
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    if (previousApiToken === undefined) delete process.env.COACH_LOOP_API_TOKEN;
    else process.env.COACH_LOOP_API_TOKEN = previousApiToken;
  }
});
