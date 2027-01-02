// Converts exercise logs saved before weights were entered per side.
// The rules live in exercise-guidance.js, shared with the browser; this file
// walks the store. migrateStore runs it on every read and write.
const { exerciseLogVolume, normalizeWeightBasis, withExerciseWeightBasis } = require("./exercise-guidance");

const WEIGHT_BASIS_VERSION = 1;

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
        titles = titles || plannedExerciseTitles(store.plans);
        current = migrateLog(log, titles.get(`${activityId}\u0000${exerciseId}`) || "");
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
