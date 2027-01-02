// Converts exercise logs saved before weights were entered per side.
// The rules live in exercise-guidance.js, shared with the browser; this file
// walks the store. migrateStore runs it on every read and write.
const { exerciseLogVolume, normalizeWeightBasis, withExerciseWeightBasis } = require("./exercise-guidance");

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
      if (!normalizeWeightBasis(log.weight_basis)) {
        if (isConfirmedPerSide(log, store.plans, activityId, exerciseId)) {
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
