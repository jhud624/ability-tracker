const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");

const {
  ambiguousTotalReason,
  exerciseLogVolume,
  exerciseVolumeFormulaText,
  formatLoggedWeight,
  prefillFromLog,
  sidednessTitle,
  unilateralRepsLabel,
  weightForTitle,
  weightLabel
} = require("../exercise-guidance");
const { createCoachSummary, createDefaultState, migrateStore, startServer } = require("../server");

const clone = (value) => JSON.parse(JSON.stringify(value));

// rows: { id: [planned title, log] }
function storeWith(rows) {
  const store = createDefaultState(new Date("2026-12-20T12:00:00"));
  store.plans = [{
    plan_id: "plan",
    week_start_date: "2026-12-14",
    goals: [],
    activities: [{
      activity_id: "act",
      date: "2026-12-20",
      title: "Full body",
      type: "strength",
      subtasks: Object.entries(rows).map(([id, [title]]) => ({ subtask_id: id, title }))
    }]
  }];
  store.active_plan_id = "plan";
  store.exercise_logs = {
    act: Object.fromEntries(Object.entries(rows).map(([id, [, log]]) => [id, { exercise_id: id, ...log }]))
  };
  return store;
}

test("volume counts both sides for per-side weights and leaves totals alone", () => {
  assert.equal(exerciseLogVolume({ weight_lbs: 20, weight_basis: "per_side", sets: 2, reps: 10 }), 800);
  assert.equal(exerciseLogVolume({ weight_lbs: 135, weight_basis: "total", sets: 3, reps: 8 }), 3240);
  assert.equal(exerciseLogVolume({ weight_lbs: 40, sets: 2, reps: 10 }), 800, "no basis is an old total");
  assert.equal(
    exerciseLogVolume({ weight_lbs: 40, weight_basis: "per_side", sets: 2, duration_seconds: 30 }),
    0,
    "loaded-timed work has no reps and adds no volume"
  );
  assert.match(exerciseVolumeFormulaText("Dead bug"), /weight per side x sets x reps per side x 2 sides/);
  assert.match(exerciseVolumeFormulaText("Back squat"), /total weight x sets x reps\./);
});

test("the weight label is per side exactly when the reps label is, including after a swap", () => {
  const titles = [
    "Dead bug — 2 sets of 10 reps per side",
    "Step-ups — 2 sets of 8 reps per leg",
    "Seated hammer curl",
    "Suitcase carry — 3x40 sec",
    "Barbell back squat — 3x8",
    "Incline dumbbell press",
    "Cable curl or incline dumbbell curl",
    "T-bar row (rack landmine) or chest-supported dumbbell row",
    "Seated low-pulley row (or chest-supported dumbbell row)"
  ];
  for (const title of titles) {
    assert.equal(weightLabel(title) === "lb / side", unilateralRepsLabel(title) !== "reps", title);
  }
  assert.equal(weightLabel("Dead bug"), "lb / side");
  assert.equal(weightLabel("Barbell back squat"), "total lb");

  const prescriptionTitle = "T-bar row (rack landmine) or chest-supported dumbbell row — 2x10";
  const swapped = (selectedTitle) => weightLabel(sidednessTitle({ prescriptionTitle, selectedTitle }));
  assert.equal(swapped("Chest-supported dumbbell row"), "lb / side");
  assert.equal(swapped("T-bar row (rack landmine)"), "total lb");
});

test("migration halves sided totals once, keeps volume, and never halves again", () => {
  const store = storeWith({
    bug40: ["Dead bug — 2 sets of 10 reps per side", { title: "Dead bug", weight_lbs: 40, sets: 2, reps: 10, total_weight_lbs: 800 }],
    bug30: ["Dead bug — 2 sets of 10 reps per side", { title: "Dead bug", weight_lbs: 30, sets: 2, reps: 10, total_weight_lbs: 600 }],
    curl: ["Seated biceps curl — 3x10-12", { title: "Seated biceps curl", weight_lbs: 77, sets: 3, reps: 12, total_weight_lbs: 2772 }],
    squat: ["Barbell back squat — 3x8", { title: "Barbell back squat", weight_lbs: 135, sets: 3, reps: 8, total_weight_lbs: 3240 }]
  });
  const original = clone(store.exercise_logs);
  const once = migrateStore(store);
  const logs = once.exercise_logs.act;

  assert.deepEqual([logs.bug40.weight_lbs, logs.bug40.weight_basis, logs.bug40.total_weight_lbs], [20, "per_side", 800]);
  assert.deepEqual([logs.bug30.weight_lbs, logs.bug30.weight_basis, logs.bug30.total_weight_lbs], [15, "per_side", 600]);
  assert.deepEqual([logs.curl.weight_lbs, logs.curl.total_weight_lbs, logs.curl.converted_from_total_lbs], [38.5, 2772, 77]);
  assert.deepEqual([logs.squat.weight_lbs, logs.squat.weight_basis, logs.squat.total_weight_lbs], [135, "total", 3240]);
  assert.equal(once.weight_basis_version, 1);
  assert.deepEqual(once.weight_basis_review, []);
  assert.deepEqual(store.exercise_logs, original, "the input store is not changed");

  const again = migrateStore(migrateStore(clone(once)));
  assert.deepEqual(again.exercise_logs, once.exercise_logs);

  // A log written by an older deploy after the first conversion is still a total.
  again.exercise_logs.act.late = { title: "Dead bug", weight_lbs: 40, sets: 1, reps: 10 };
  const mixed = migrateStore(again).exercise_logs.act;
  assert.equal(mixed.late.weight_lbs, 20);
  assert.equal(mixed.bug40.weight_lbs, 20);
});

// [date, activity id, exercise id, title, sets, volume when 35 is per side]
const CONFIRMED_HAMMER_CURLS = [
  ["2026-07-20", "act-2026-07-20-full-atg-back-arms", "act-2026-07-20-full-atg-back-arms-17", "Hammer curl — 2x10–12", 2, 2100],
  ["2026-11-18", "act-2026-11-18-fullbody-b-goblet", "st-2026-11-18-hammer-curl", "Seated hammer curl", 3, 3150],
  ["2026-12-02", "act-2026-12-02-fullbody-b-goblet", "st-2026-12-02-hammer-curl", "Seated hammer curl", 3, 3150],
  ["2026-12-26", "act-2026-12-26-fullbody-b-reduced", "st-2026-12-26-hammer-curl", "Seated hammer curl", 3, 3150]
];

function confirmedHammerStore({ planned = false, plannedDate, log: changes = {} } = {}) {
  const store = storeWith({});
  for (const [date, activityId, exerciseId, title, sets] of CONFIRMED_HAMMER_CURLS) {
    const log = { exercise_id: exerciseId, title, weight_lbs: 35, sets, reps: 15, total_weight_lbs: 35 * sets * 15, ...changes };
    store.exercise_logs[activityId] = { [exerciseId]: log };
    if (planned) {
      store.plans[0].activities.push({
        activity_id: activityId,
        date: plannedDate || date,
        title: "Full body",
        type: "strength",
        subtasks: [{ subtask_id: exerciseId, title }]
      });
    }
  }
  return store;
}

const confirmedLogs = (store) => CONFIRMED_HAMMER_CURLS.map(([, activityId, exerciseId]) => store.exercise_logs[activityId][exerciseId]);

test("the four hammer curls confirmed as 35 per hand are not halved, with or without their plan", () => {
  for (const planned of [false, true]) {
    const store = confirmedHammerStore({ planned });
    const original = clone(store);
    const first = migrateStore(store);
    confirmedLogs(first).forEach((log, index) => {
      const [date, , , title, , volume] = CONFIRMED_HAMMER_CURLS[index];
      assert.deepEqual(
        [log.title, log.weight_lbs, log.weight_basis, log.total_weight_lbs, log.confirmed_per_side_original_lbs],
        [title, 35, "per_side", volume, 35],
        date
      );
      assert.equal("converted_from_total_lbs" in log, false, "35 was never a total");
      assert.equal(formatLoggedWeight(log, log.title), "35 lb/side");
    });
    const volume = (logs) => logs.reduce((sum, log) => sum + exerciseLogVolume(log), 0);
    assert.equal(volume(confirmedLogs(first)) - volume(confirmedLogs(original)), 5775);
    assert.deepEqual(first.weight_basis_review, []);
    assert.deepEqual([store.exercise_logs, store.plans], [original.exercise_logs, original.plans], "the input store is not changed");

    assert.deepEqual(migrateStore(migrateStore(clone(first))).exercise_logs, first.exercise_logs);
    // Restoring the old store converts it to the same result.
    assert.deepEqual(migrateStore(clone(original)).exercise_logs, first.exercise_logs);
  }
});

test("every other hammer curl is still halved, including others logged at 35", () => {
  const store = confirmedHammerStore();
  const hammer = (weight) => ({ title: "Seated hammer curl", weight_lbs: weight, sets: 3, reps: 15, total_weight_lbs: weight * 45 });
  const [, decemberActivity, decemberExercise] = CONFIRMED_HAMMER_CURLS[3];
  store.exercise_logs["act-2026-12-20-other"] = { "st-2026-12-20-hammer-curl": hammer(35), [decemberExercise]: hammer(35), heavy: hammer(70) };
  store.exercise_logs[decemberActivity].second = hammer(35);
  const logs = migrateStore(store).exercise_logs;
  const others = [...Object.values(logs["act-2026-12-20-other"]), logs[decemberActivity].second];
  assert.deepEqual(
    others.map((log) => [log.weight_lbs, log.weight_basis, log.total_weight_lbs, log.converted_from_total_lbs, log.confirmed_per_side_original_lbs]),
    [[17.5, "per_side", 1575, 35, undefined], [17.5, "per_side", 1575, 35, undefined], [35, "per_side", 3150, 70, undefined], [17.5, "per_side", 1575, 35, undefined]]
  );
});

test("a confirmed log that no longer matches what was confirmed follows the normal rules", () => {
  const cases = [
    [{ log: { weight_lbs: 70 } }, [35, "per_side", 70]],
    [{ log: { title: "Barbell curl" } }, [35, "total", undefined]],
    [{ planned: true, plannedDate: "2026-12-19" }, [17.5, "per_side", 35]]
  ];
  for (const [options, expected] of cases) {
    for (const log of confirmedLogs(migrateStore(confirmedHammerStore(options)))) {
      assert.deepEqual([log.weight_lbs, log.weight_basis, log.converted_from_total_lbs], expected, JSON.stringify(options));
      assert.equal(log.confirmed_per_side_original_lbs, undefined);
    }
  }
  // A weight already entered per side is left as it is.
  const entered = confirmedHammerStore({ log: { weight_lbs: 30, weight_basis: "per_side" } });
  assert.deepEqual(migrateStore(entered).exercise_logs, entered.exercise_logs);
});

// The six totals the athlete settled one by one.
const SETTLED_LOGS = [
  { date: "2026-07-10", activity: "act-2026-07-10-upper-arms-core-back", id: "act-2026-07-10-upper-arms-core-back-11", title: "Cable curl or incline dumbbell curl — 2x10–15", old: 40, weight: 20, basis: "per_side", shown: "20 lb/side", reps: "10 reps/side" },
  { date: "2026-07-10", activity: "act-2026-07-10-upper-arms-core-back", id: "act-2026-07-10-upper-arms-core-back-6", title: "Chest-supported dumbbell row or cable row — 3x8–12", old: 70, weight: 35, basis: "per_side", shown: "35 lb/side", reps: "10 reps/side" },
  { date: "2026-08-07", activity: "act-2026-08-06-lower-body-hips-back-health", id: "2026-08-07-db-plank-pull-through", title: "CORE 3 — Dumbbell plank pull-through — 3x8-10 drags per side; keep hips square and resist rotation hard", old: 35, weight: 35, basis: "total", shown: "35 lb total", reps: "10 reps/side" },
  { date: "2026-08-10", activity: "act-2026-08-10-back-arms-core-combined", id: "st-2026-08-10-ql-extension", title: "Finisher: ATG QL extension — 2x6-8 each side, gentle controlled range", old: 15, weight: 15, basis: "total", shown: "15 lb total", reps: "10 reps/side" },
  { date: "2026-12-20", activity: "act-2026-12-20-strength-optional-full-body-b-comeback-primer-light-g", id: "st-2026-12-20-low-row", title: "Seated low-pulley row (or chest-supported dumbbell row)", old: 90, weight: 90, basis: "total", shown: "90 lb total", reps: "10" },
  { date: "2026-12-26", activity: "act-2026-12-26-fullbody-b-reduced", id: "st-2026-12-26-t-bar-row", title: "T-bar row (rack landmine) or chest-supported dumbbell row", old: 135, weight: 135, basis: "total", shown: "135 lb", reps: "10" }
];

function settledStore({ date, planTitle, log: changes = {} } = {}) {
  const store = storeWith({});
  for (const item of SETTLED_LOGS) {
    let activity = store.plans[0].activities.find((entry) => entry.activity_id === item.activity);
    if (!activity) {
      activity = { activity_id: item.activity, date: date || item.date, title: "Lift", type: "strength", subtasks: [] };
      store.plans[0].activities.push(activity);
    }
    activity.subtasks.push({ subtask_id: item.id, title: planTitle || item.title });
    store.exercise_logs[item.activity] = {
      ...store.exercise_logs[item.activity],
      [item.id]: { exercise_id: item.id, title: item.title, weight_lbs: item.old, sets: 3, reps: 10, total_weight_lbs: item.old * 30, ...changes }
    };
  }
  return store;
}

const settledLog = (store, item) => store.exercise_logs[item.activity][item.id];

test("the six settled totals are converted or kept as decided, without a flag", () => {
  const store = settledStore();
  const original = clone(store);
  const first = migrateStore(store);
  for (const item of SETTLED_LOGS) {
    const log = settledLog(first, item);
    assert.deepEqual(
      [log.title, log.weight_lbs, log.weight_basis, log.confirmed_weight_basis, log.converted_from_total_lbs],
      [item.title, item.weight, item.basis, item.basis, item.basis === "per_side" ? item.old : undefined],
      item.id
    );
    assert.equal("weight_review" in log, false, item.id);
    // Both conversions keep their volume: half the weight, two sides.
    assert.deepEqual([log.total_weight_lbs, exerciseLogVolume(log)], [item.old * 30, item.old * 30], item.id);
    assert.equal(formatLoggedWeight(log, log.title), item.shown);
    assert.equal(weightLabel(log.title, item.basis), item.basis === "per_side" ? "lb / side" : "total lb");
  }
  assert.deepEqual(first.weight_basis_review, []);
  assert.deepEqual(store.exercise_logs, original.exercise_logs, "the input store is not changed");

  assert.deepEqual(migrateStore(migrateStore(clone(first))).exercise_logs, first.exercise_logs);
  assert.deepEqual(migrateStore(clone(original)).exercise_logs, first.exercise_logs, "an old backup converts to the same result");
  // A store converted before the decisions holds the same totals with a flag.
  const flagged = settledStore({ log: { weight_basis: "total", weight_review: "mixed_alternatives" } });
  assert.deepEqual(migrateStore(flagged).exercise_logs, first.exercise_logs);
});

test("similar logs, and settled ones that changed, follow the normal rules", () => {
  const plain = settledStore();
  for (const item of SETTLED_LOGS) {
    plain.exercise_logs[item.activity][`${item.id}-copy`] = { ...settledLog(plain, item) };
    plain.exercise_logs[`${item.activity}-copy`] = { ...plain.exercise_logs[`${item.activity}-copy`], [item.id]: { ...settledLog(plain, item) } };
  }
  const copies = migrateStore(plain);
  assert.equal(copies.weight_basis_review.length, 12);
  assert.ok(copies.weight_basis_review.every((item) => /-copy$/.test(item.activity_id) || /-copy$/.test(item.exercise_id)));

  for (const options of [{ date: "2026-08-06" }, { log: { weight_lbs: 50 } }]) {
    const changed = migrateStore(settledStore(options));
    assert.equal(changed.weight_basis_review.length, 6, JSON.stringify(options));
    for (const item of SETTLED_LOGS) {
      const log = settledLog(changed, item);
      assert.deepEqual([log.weight_lbs, log.weight_basis, log.confirmed_weight_basis], [options.log?.weight_lbs || item.old, "total", undefined], item.id);
    }
  }
  const swapped = migrateStore(settledStore({ planTitle: "Dumbbell row", log: { title: "Dumbbell row" } }));
  for (const item of SETTLED_LOGS) {
    assert.deepEqual([settledLog(swapped, item).weight_lbs, settledLog(swapped, item).confirmed_weight_basis], [item.old / 2, undefined], item.id);
  }
  // Without its plan, the only date left for the pull-through is the Aug 6 in
  // its activity id, so it is not assumed to be the confirmed log.
  const unplanned = settledStore();
  unplanned.plans = [];
  assert.deepEqual(migrateStore(unplanned).weight_basis_review.map((item) => item.exercise_id), ["2026-08-07-db-plank-pull-through"]);
});

test("a settled log is suggested only in its own unit", () => {
  const migrated = migrateStore(settledStore());
  const [curl, row, pull, ql, low, tbar] = SETTLED_LOGS.map((item) => settledLog(migrated, item));
  // These titles ask for the other unit, so nothing is restated.
  for (const log of [curl, row, pull, ql, low]) assert.equal(prefillFromLog(log, log.title), null, log.title);
  assert.equal(prefillFromLog(tbar, tbar.title).weight_lbs, "135");
  assert.equal(prefillFromLog(curl, "Incline dumbbell curl").weight_lbs, "20");
  assert.equal(prefillFromLog(low, "Cable row").weight_lbs, "90");
});

test("coach summary states the settled weights as decided", () => {
  const text = createCoachSummary(migrateStore(settledStore()), new Date("2026-12-20T12:00:00")).summary_text;
  for (const item of SETTLED_LOGS) {
    const sides = item.basis === "per_side" ? " x 2 sides" : "";
    assert.ok(text.includes(`${item.title}: ${item.shown} x 3 x ${item.reps}${sides} = ${item.old * 30} lb`), `${item.title}\n${text}`);
  }
});

test("editing a settled log keeps its weight, basis, and settled state", async (t) => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-loop-settled-"));
  process.env.COACH_LOOP_DATA_DIR = dataDir;
  fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(settledStore()));
  const server = startServer(0);
  if (!server.listening) await once(server, "listening");
  t.after(() => {
    server.close();
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const save = async (item, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/activities/${item.activity}/exercise-log`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.COACH_LOOP_API_TOKEN ? { authorization: `Bearer ${process.env.COACH_LOOP_API_TOKEN}` } : {})
      },
      body: JSON.stringify({ exercise_id: item.id, reps: 10, ...body })
    });
    const result = await response.json();
    return response.status === 200 ? { log: settledLog(result, item), review: result.weight_basis_review } : result;
  };
  for (const item of SETTLED_LOGS) {
    const bodies = [
      { title: item.title, weight_lbs: item.weight, weight_basis: item.basis, sets: 4 },
      // No title, as an MCP client may send it.
      { weight_lbs: item.weight, weight_basis: item.basis, sets: 4, require_weight_basis: true },
      // A tab opened before the update still shows and sends the old total.
      { title: item.title, weight_lbs: item.old, sets: 4 }
    ];
    for (const body of bodies) {
      const { log, review } = await save(item, body);
      assert.deepEqual(
        [log.weight_lbs, log.weight_basis, log.confirmed_weight_basis, log.weight_review, log.total_weight_lbs],
        [item.weight, item.basis, item.basis, undefined, item.old * 40],
        JSON.stringify(body)
      );
      assert.deepEqual(review, []);
    }
  }
  const [curl, , , , low] = SETTLED_LOGS;
  assert.match((await save(curl, { title: curl.title, weight_lbs: 20, sets: 3, require_weight_basis: true })).error, /weight_basis/);
  const retyped = (await save(low, { title: low.title, weight_lbs: 95, weight_basis: "total", sets: 3 })).log;
  assert.deepEqual([retyped.weight_lbs, retyped.weight_basis, retyped.weight_review], [95, "total", undefined]);
  // A swap is another movement, and a stated per-side weight is taken as stated.
  const perSide = (await save(low, { title: low.title, weight_lbs: 45, weight_basis: "per_side", sets: 3 })).log;
  assert.deepEqual([perSide.weight_lbs, perSide.weight_basis, perSide.confirmed_weight_basis], [45, "per_side", undefined]);
  const swapped = (await save(curl, { title: "Cable curl", weight_lbs: 40, weight_basis: "total", sets: 3 })).log;
  assert.deepEqual([swapped.weight_lbs, swapped.weight_basis, swapped.confirmed_weight_basis], [40, "total", undefined]);
});

test("per-side, zero, and blank weights are not converted", () => {
  const logs = migrateStore(storeWith({
    fresh: ["Dead bug", { title: "Dead bug", weight_lbs: 20, weight_basis: "per_side", sets: 2, reps: 10, total_weight_lbs: 800 }],
    zero: ["Bird-dog", { title: "Bird-dog", weight_lbs: 0, sets: 2, reps: 5, total_weight_lbs: 0 }],
    blank: ["Dead bug", { title: "Dead bug", weight_lbs: null, sets: 2, reps: 10, total_weight_lbs: 0 }]
  })).exercise_logs.act;
  assert.deepEqual([logs.fresh.weight_lbs, logs.fresh.total_weight_lbs], [20, 800]);
  assert.equal(logs.zero.weight_lbs, 0);
  assert.equal(logs.blank.weight_lbs, null);
});

test("ambiguous totals keep their numbers and are listed with a reason", () => {
  const cases = {
    tbar: ["", "T-bar row (rack landmine) or chest-supported dumbbell row", 135, "mixed_alternatives"],
    cable: ["", "Cable curl or incline dumbbell curl — 2x10–15", 40, "mixed_alternatives"],
    pulley: ["", "Seated low-pulley row (or chest-supported dumbbell row)", 90, "mixed_alternatives"],
    slash: ["", "Barbell/dumbbell curl — 3x10", 70, "mixed_alternatives"],
    swap: ["Barbell curl — 3x10", "Dumbbell curl", 70, "sidedness_differs_from_plan"],
    carry: ["Suitcase carry — 3x40 sec", "Suitcase carry", 40, "single_implement"],
    onearm: ["", "Single-arm dumbbell row", 50, "single_implement"],
    bar: ["", "Barbell split squat — 3x8", 95, "shared_implement"],
    odd: ["", "Lateral raise", 32.5, "fractional_half"]
  };
  const store = storeWith(Object.fromEntries(Object.entries(cases).map(([id, [plan, title, weight]]) =>
    [id, [plan, { title, weight_lbs: weight, sets: 2, reps: 10, total_weight_lbs: weight * 20 }]])));
  const first = migrateStore(store);
  const second = migrateStore(clone(first));
  for (const [id, [, , weight, reason]] of Object.entries(cases)) {
    const log = second.exercise_logs.act[id];
    assert.deepEqual([log.weight_lbs, log.total_weight_lbs, log.weight_basis, log.weight_review], [weight, weight * 20, "total", reason], id);
  }
  assert.deepEqual(
    second.weight_basis_review.map((item) => [item.exercise_id, item.reason]).sort(),
    Object.entries(cases).map(([id, item]) => [id, item[3]]).sort()
  );

  for (const title of [
    "Barbell/EZ-bar curl — 3x8–12",
    "Overhead triceps extension or cable pressdown — 3x10–15",
    "Step-ups — 2 sets of 8 reps per leg, bodyweight or light dumbbells",
    "ARM 1 — Standing dumbbell curl — 3x10-15; use Tuesday’s load if clean",
    "Back extension — 2 sets of 8 reps at bodyweight or the last easy load"
  ]) {
    assert.equal(ambiguousTotalReason({ title, weight_lbs: 70 }), null, title);
  }
});

test("history is shown and suggested in the unit the card asks for", () => {
  const perSide = { title: "Dumbbell curl", weight_lbs: 35, weight_basis: "per_side", sets: 3, reps: 10 };
  const total = { title: "Barbell curl", weight_lbs: 70, weight_basis: "total", sets: 3, reps: 10 };
  const flagged = { title: "Suitcase carry", weight_lbs: 40, weight_basis: "total", weight_review: "single_implement", sets: 2, duration_seconds: 30 };
  assert.equal(formatLoggedWeight(perSide, "Dumbbell curl"), "35 lb/side");
  assert.equal(formatLoggedWeight(perSide, "Barbell curl"), "70 lb");
  assert.equal(formatLoggedWeight(total, "Dumbbell curl"), "35 lb/side");
  assert.equal(formatLoggedWeight(flagged, "Suitcase carry"), "40 lb total");
  assert.equal(weightForTitle(flagged, "Suitcase carry"), null);
  assert.equal(prefillFromLog(perSide, "Barbell curl").weight_lbs, "70");
  assert.equal(prefillFromLog(total, "Dumbbell curl").weight_lbs, "35");
  assert.equal(prefillFromLog(flagged, "Suitcase carry"), null);
});

test("coach summary states per-side weights and uses the same volume", () => {
  const summary = createCoachSummary(migrateStore(storeWith({
    bug: ["Dead bug — 10 reps per side", { title: "Dead bug", weight_lbs: 40, sets: 2, reps: 10 }],
    row: ["", { title: "Seated low-pulley row (or chest-supported dumbbell row)", weight_lbs: 90, sets: 2, reps: 10 }]
  })), new Date("2026-12-20T12:00:00"));
  assert.match(summary.summary_text, /Dead bug: 20 lb\/side x 2 x 10 reps\/side x 2 sides = 800 lb/);
  assert.match(summary.summary_text, /90 lb total x 2 x 10 reps\/arm = 1800 lb/);
  assert.match(summary.summary_text, /total weight moved 2600 lb/);
});

test("saves, backup restores, and plan imports never halve a weight twice", async (t) => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-loop-weight-"));
  process.env.COACH_LOOP_DATA_DIR = dataDir;
  const store = storeWith({
    bug: ["Dead bug — 2 sets of 10 reps per side", { title: "Dead bug", weight_lbs: 40, sets: 2, reps: 10, total_weight_lbs: 800 }],
    curl: ["Seated hammer curl — 3x10", {}],
    squat: ["Barbell back squat — 3x8", {}],
    carry: ["Suitcase carry — 3x40 sec", {}]
  });
  delete store.exercise_logs.act.curl;
  delete store.exercise_logs.act.squat;
  delete store.exercise_logs.act.carry;
  fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(store));
  // A backup taken before this change holds the same unmarked totals.
  fs.mkdirSync(path.join(dataDir, "backups"));
  fs.writeFileSync(path.join(dataDir, "backups", "backup-old.json"), JSON.stringify({ backup_id: "backup-old", created_at: "2026-12-20", reason: "manual", store }));

  const server = startServer(0);
  if (!server.listening) await once(server, "listening");
  t.after(() => {
    server.close();
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const call = async (method, url, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
      method,
      headers: {
        "content-type": "application/json",
        ...(process.env.COACH_LOOP_API_TOKEN ? { authorization: `Bearer ${process.env.COACH_LOOP_API_TOKEN}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    return { status: response.status, body: await response.json() };
  };
  const save = async (body) => {
    const result = await call("POST", "/api/activities/act/exercise-log", body);
    return result.status === 200 ? result.body.exercise_logs.act[body.exercise_id] : result;
  };
  const bugWeight = async () => (await call("GET", "/api/state")).body.exercise_logs.act.bug.weight_lbs;

  assert.equal(await bugWeight(), 20);
  assert.equal(await bugWeight(), 20);

  const typed = await save({ exercise_id: "curl", title: "Seated hammer curl", weight_lbs: "35", weight_basis: "per_side", sets: "3", reps: "10" });
  assert.deepEqual([typed.weight_lbs, typed.weight_basis, typed.total_weight_lbs], [35, "per_side", 2100]);
  const squat = await save({ exercise_id: "squat", title: "Barbell back squat", weight_lbs: 135, sets: 3, reps: 8, require_weight_basis: true });
  assert.deepEqual([squat.weight_lbs, squat.weight_basis, squat.total_weight_lbs], [135, "total", 3240]);
  assert.equal(await bugWeight(), 20, "writing another log persists the conversion once");

  // A tab opened before the update posts a total with no basis.
  const oldTab = await save({ exercise_id: "curl", title: "Seated hammer curl", weight_lbs: "70", sets: "3", reps: "10" });
  assert.deepEqual([oldTab.weight_lbs, oldTab.weight_basis, oldTab.total_weight_lbs], [35, "per_side", 2100]);
  const oldCarry = await save({ exercise_id: "carry", title: "Suitcase carry", weight_lbs: "40", sets: "3", duration_seconds: "40" });
  assert.deepEqual([oldCarry.weight_lbs, oldCarry.weight_review], [40, "single_implement"]);
  const carry = await save({ exercise_id: "carry", title: "Suitcase carry", weight_lbs: "40", weight_basis: "per_side", sets: "3", duration_seconds: "40" });
  assert.deepEqual([carry.weight_lbs, carry.weight_basis, carry.weight_review, carry.total_weight_lbs], [40, "per_side", undefined, 0]);

  // MCP writes have to say what a sided weight means.
  const refused = await save({ exercise_id: "curl", title: "Seated hammer curl", weight_lbs: 70, sets: 3, reps: 10, require_weight_basis: true });
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /weight_basis/);
  const invalid = await save({ exercise_id: "curl", title: "Seated hammer curl", weight_lbs: 70, weight_basis: "each" });
  assert.equal(invalid.status, 400);

  // The title is optional. Without one the log belongs to the planned movement.
  const untitled = { exercise_id: "bug", sets: 2, reps: 10 };
  const unstated = await save({ ...untitled, weight_lbs: 40, require_weight_basis: true });
  assert.equal(unstated.status, 400);
  assert.match(unstated.body.error, /^Dead bug is worked one side at a time.*weight_basis/);
  for (const body of [
    { weight_lbs: 20, weight_basis: "per_side", require_weight_basis: true },
    { weight_lbs: 40, weight_basis: "total", require_weight_basis: true },
    { weight_lbs: 40 },
    { weight_lbs: 40, title: "  " }
  ]) {
    const log = await save({ ...untitled, ...body });
    assert.deepEqual(
      [log.title, log.weight_lbs, log.weight_basis, log.weight_review, log.total_weight_lbs],
      ["Dead bug", 20, "per_side", undefined, 800],
      JSON.stringify(body)
    );
  }
  const untitledSquat = await save({ exercise_id: "squat", weight_lbs: 135, sets: 3, reps: 8, require_weight_basis: true });
  assert.deepEqual([untitledSquat.title, untitledSquat.weight_lbs, untitledSquat.weight_basis, untitledSquat.weight_review], ["Barbell back squat", 135, "total", undefined]);
  const untitledCarry = await save({ exercise_id: "carry", weight_lbs: 40, sets: 3, duration_seconds: 40 });
  assert.deepEqual([untitledCarry.title, untitledCarry.weight_lbs, untitledCarry.weight_review], ["Suitcase carry", 40, "single_implement"]);
  // A supplied title is still a swap, and an unplanned exercise keeps its id.
  const swapped = await save({ exercise_id: "squat", title: "Dumbbell curl", weight_lbs: 35, weight_basis: "per_side", sets: 3, reps: 10 });
  assert.deepEqual([swapped.title, swapped.weight_lbs, swapped.weight_basis], ["Dumbbell curl", 35, "per_side"]);
  assert.equal((await save({ exercise_id: "extra", sets: 3, reps: 10 })).title, "extra");

  // The card returns an untouched flagged total with its reason. It stays whole
  // even when the rules would halve a fresh total under this title.
  const kept = { exercise_id: "curl", title: "Seated hammer curl", weight_lbs: "70", weight_basis: "total", sets: "4", reps: "10" };
  const flagged = await save({ ...kept, weight_review: "sidedness_differs_from_plan" });
  assert.deepEqual([flagged.weight_lbs, flagged.weight_basis, flagged.weight_review, flagged.total_weight_lbs], [70, "total", "sidedness_differs_from_plan", 2800]);
  const unknownReason = await save({ ...kept, weight_review: "made up" });
  assert.deepEqual([unknownReason.weight_lbs, unknownReason.weight_basis, unknownReason.weight_review], [35, "per_side", undefined]);

  const imported = await call("POST", "/api/plans/import", {
    week_start_date: "2026-12-14",
    goals: ["Keep training"],
    activities: [{ activity_id: "other", date: "2026-12-19", title: "Lift", type: "strength", required_or_optional: "required", subtasks: ["Dead bug — 2 sets of 10 reps per side"] }]
  });
  assert.equal(imported.status, 201, JSON.stringify(imported.body).slice(0, 300));
  assert.equal(await bugWeight(), 20);

  const restored = await call("POST", "/api/backups/backup-old/restore");
  assert.equal(restored.status, 200);
  assert.equal(restored.body.exercise_logs.act.bug.weight_lbs, 20);
  await save({ exercise_id: "squat", title: "Barbell back squat", weight_lbs: 140, weight_basis: "total", sets: 3, reps: 8 });
  assert.equal(await bugWeight(), 20);
  const newest = (await call("GET", "/api/backups")).body.backups[0].backup_id;
  assert.equal((await call("POST", `/api/backups/${newest}/restore`)).body.exercise_logs.act.bug.weight_lbs, 20);
  assert.equal(await bugWeight(), 20);
});
