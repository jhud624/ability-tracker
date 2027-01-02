// Converts exercise logs saved before weights were entered per side.
// The rules live in exercise-guidance.js, shared with the browser; this file
// walks the store. migrateStore runs it on every read and write.
const { exerciseLogVolume, movementNameText, normalizeWeightBasis, withExerciseWeightBasis } = require("./exercise-guidance");

const WEIGHT_BASIS_VERSION = 1;

// The athlete confirmed that these four hammer curls were logged as 35 lb in
// each hand, not as a total, so they keep 35 and are not halved. Nothing in the
// logs shows this, so do not widen the list into a rule about hammer curls.
const CONFIRMED_PER_SIDE_LOGS = [
  { date: "2026-07-20", activity_id: "act-2026-07-20-full-atg-back-arms", exercise_id: "act-2026-07-20-full-atg-back-arms-17", weight_lbs: 35 },
  { date: "2026-11-18", activity_id: "act-2026-11-18-fullbody-b-goblet", exercise_id: "st-2026-11-18-hammer-curl", weight_lbs: 35 },
  { date: "2026-12-02", activity_id: "act-2026-12-02-fullbody-b-goblet", exercise_id: "st-2026-12-02-hammer-curl", weight_lbs: 35 },
  { date: "2026-12-26", activity_id: "act-2026-12-26-fullbody-b-reduced", exercise_id: "st-2026-12-26-hammer-curl", weight_lbs: 35 }
];

// Six totals the rules below cannot settle, decided by the athlete one by one.
// "per_side" was a pair and is halved; "total" keeps its number. Their titles
// suggest the other basis or several movements, so the decision is stored on
// the log as confirmed_weight_basis. Do not widen the list into title rules.
const CONFIRMED_BASIS_LOGS = [
  { date: "2026-07-10", activity_id: "act-2026-07-10-upper-arms-core-back", exercise_id: "act-2026-07-10-upper-arms-core-back-11", movement: "Cable curl or incline dumbbell curl", weight_lbs: 40, basis: "per_side" },
  { date: "2026-07-10", activity_id: "act-2026-07-10-upper-arms-core-back", exercise_id: "act-2026-07-10-upper-arms-core-back-6", movement: "Chest-supported dumbbell row or cable row", weight_lbs: 70, basis: "per_side" },
  // Planned for Aug 7, although its activity id says Aug 6.
  { date: "2026-08-07", activity_id: "act-2026-08-06-lower-body-hips-back-health", exercise_id: "2026-08-07-db-plank-pull-through", movement: "CORE 3 — Dumbbell plank pull-through", weight_lbs: 35, basis: "total" },
  { date: "2026-08-10", activity_id: "act-2026-08-10-back-arms-core-combined", exercise_id: "st-2026-08-10-ql-extension", movement: "Finisher: ATG QL extension", weight_lbs: 15, basis: "total" },
  { date: "2026-12-20", activity_id: "act-2026-12-20-strength-optional-full-body-b-comeback-primer-light-g", exercise_id: "st-2026-12-20-low-row", movement: "Seated low-pulley row (or chest-supported dumbbell row)", weight_lbs: 90, basis: "total" },
  { date: "2026-12-26", activity_id: "act-2026-12-26-fullbody-b-reduced", exercise_id: "st-2026-12-26-t-bar-row", movement: "T-bar row (rack landmine) or chest-supported dumbbell row", weight_lbs: 135, basis: "total" }
];

// The planned date, or the one in the activity id once the plan is gone.
function activityDate(plans, activityId) {
  for (const plan of plans || []) {
    const activity = (plan?.activities || []).find((item) => item.activity_id === activityId);
    if (activity?.date) return activity.date;
  }
  return activityId.match(/^act-(\d{4}-\d{2}-\d{2})-/)?.[1] || "";
}

// A log that now holds another weight or movement is not the one that was
// confirmed, so it goes through the normal rules.
function isConfirmedPerSide(log, plans, activityId, exerciseId) {
  const confirmed = CONFIRMED_PER_SIDE_LOGS.find((item) => item.activity_id === activityId && item.exercise_id === exerciseId);
  return Boolean(confirmed)
    && Number(log.weight_lbs) === confirmed.weight_lbs
    && /hammer curl/i.test(log.title || "")
    && activityDate(plans, activityId) === confirmed.date;
}

// The confirmed basis, or undefined when the log is not one of the six or no
// longer holds what was confirmed.
function confirmedBasisFor(log, plans, activityId, exerciseId) {
  const confirmed = CONFIRMED_BASIS_LOGS.find((item) => item.activity_id === activityId && item.exercise_id === exerciseId);
  const matches = confirmed
    && Number(log.weight_lbs) === confirmed.weight_lbs
    && movementNameText(log.title).toLowerCase() === confirmed.movement.toLowerCase()
    && activityDate(plans, activityId) === confirmed.date;
  return matches ? confirmed.basis : undefined;
}

function keepAsPerSide(log) {
  const next = { ...log, weight_basis: "per_side" };
  return {
    ...next,
    total_weight_lbs: exerciseLogVolume(next),
    // The number as it was logged. Unlike converted_from_total_lbs, it was
    // never a total.
    confirmed_per_side_original_lbs: Number(log.weight_lbs)
  };
}

function plannedExerciseTitles(plans) {
  const titles = new Map();
  for (const plan of plans || []) {
    for (const activity of plan?.activities || []) {
      titles.set(`${activity.activity_id}\u0000activity`, activity.title);
      for (const subtask of activity.subtasks || []) {
        titles.set(`${activity.activity_id}\u0000${subtask.subtask_id}`, subtask.title);
      }
    }
  }
  return titles;
}

function plannedExerciseTitle(plans, activityId, exerciseId) {
  return plannedExerciseTitles(plans).get(`${activityId}\u0000${exerciseId}`) || "";
}

function migrateLog(log, plannedTitle) {
  const next = withExerciseWeightBasis(log, plannedTitle);
  // Flagged logs and bilateral logs keep every number they had.
  if (next.weight_basis !== "per_side" || !(Number(next.weight_lbs) > 0)) return next;
  return {
    ...next,
    total_weight_lbs: exerciseLogVolume(next),
    // Kept so a wrong guess can be undone by hand.
    converted_from_total_lbs: Number(log.weight_lbs)
  };
}

// A log with a weight_basis has already been handled, so the per-log field, not
// the store version, is what stops a second halving. That holds when an old
// backup is restored or an older deploy writes unmarked logs again.
function migrateExerciseWeights(store) {
  const source = store.exercise_logs || {};
  let titles = null;
  const exercise_logs = {};
  const weight_basis_review = [];
  for (const [activityId, logs] of Object.entries(source)) {
    let nextLogs = logs;
    for (const [exerciseId, log] of Object.entries(logs || {})) {
      if (!log || typeof log !== "object") continue;
      let current = log;
      const unmarked = !normalizeWeightBasis(log.weight_basis);
      // A flagged log still holds its old total, so a decision can settle it
      // after an earlier conversion too.
      const confirmed = unmarked || log.weight_review
        ? confirmedBasisFor(log, store.plans, activityId, exerciseId)
        : undefined;
      if (unmarked || confirmed) {
        if (confirmed) {
          current = migrateLog({ ...log, confirmed_weight_basis: confirmed });
        } else if (isConfirmedPerSide(log, store.plans, activityId, exerciseId)) {
          current = keepAsPerSide(log);
        } else {
          titles = titles || plannedExerciseTitles(store.plans);
          current = migrateLog(log, titles.get(`${activityId}\u0000${exerciseId}`) || "");
        }
        if (nextLogs === logs) nextLogs = { ...logs };
        nextLogs[exerciseId] = current;
      }
      if (current.weight_review) {
        weight_basis_review.push({
          activity_id: activityId,
          exercise_id: exerciseId,
          title: current.title || "",
          weight_lbs: current.weight_lbs,
          reason: current.weight_review
        });
      }
    }
    exercise_logs[activityId] = nextLogs;
  }
  return { exercise_logs, weight_basis_version: WEIGHT_BASIS_VERSION, weight_basis_review };
}

module.exports = { WEIGHT_BASIS_VERSION, migrateExerciseWeights, plannedExerciseTitle };
