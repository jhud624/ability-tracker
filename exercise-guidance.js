// Shared rules for how an exercise is logged and what to suggest next time.
// Used by the browser, the plan import path, and the tests. Keeping one copy
// stops the TODAY card and a later MCP import from disagreeing.

function normalizeIdentityText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function baseExerciseTitle(title) {
  return String(title || "")
    .split(/\s+[—–-]\s+/)[0]
    .replace(/\b\d+\s*[xX×]\s*\d+.*$/g, "")
    .replace(/\b\d+\s*(min|minute|minutes|sec|second|seconds)\b.*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Display only. Keep the original prescription for logging, guidance and the form guide.
function exerciseTargetCue(title) {
  const text = String(title || "").trim().replace(/\s+/g, " ");
  const name = baseExerciseTitle(text);
  if (!name) return "";
  return text.slice(name.length)
    .replace(/^\s*[—–-]?\s*/, "")
    .split(";")[0]
    .replace(/^(\d+) sets? of /i, "$1 × ")
    .replace(/\bseconds?\b/gi, "sec")
    .replace(/\bminutes?\b/gi, "min")
    .replace(/(\d)-(?=\d)/g, "$1–")
    .trim();
}

function stripSessionLeadIn(title) {
  return String(title || "").replace(/^\s*(?:warm[\s-]?up|cool[\s-]?down)\s*:\s*/i, "");
}

const EQUIPMENT_PREFIX = /^(?:barbell|dumbbell|kettlebell|cable|band|banded|ez bar|trap bar|smith machine)\s+/;

function loosenEquipment(name) {
  let current = String(name || "");
  let previous = "";
  while (current && current !== previous) {
    previous = current;
    current = current.replace(EQUIPMENT_PREFIX, "");
  }
  return current;
}

function exerciseIdentityKey(title, glossary = []) {
  const base = normalizeIdentityText(stripSessionLeadIn(baseExerciseTitle(title)));
  const loose = loosenEquipment(base);
  if (!base && !loose) return "";
  const entry = (glossary || []).find((item) => {
    const names = [item?.canonical_name, ...(item?.aliases || [])];
    return names.some((name) => {
      const normalized = normalizeIdentityText(name);
      const loosened = loosenEquipment(normalized);
      return normalized === base || loosened === loose || normalized === loose || loosened === base;
    });
  });
  if (entry) return `glossary:${entry.glossary_id || loosenEquipment(normalizeIdentityText(entry.canonical_name))}`;
  return `name:${loose || base}`;
}

function normalizeLogMode(value) {
  const mode = String(value || "").trim().toLowerCase();
  if (mode === "check" || mode === "strength" || mode === "timed" || mode === "loaded-timed") return mode;
  return undefined;
}

function normalizeProgression(value) {
  if (typeof value !== "string") return undefined;
  const direction = value.trim().toLowerCase();
  if (direction === "up" || direction === "hold" || direction === "down") return direction;
  return undefined;
}

function isCheckOnlyTitle(title) {
  return /^\s*(log|note|record|journal|rate|review)\b/i.test(String(title || ""));
}

function isWarmupOrCooldown(title) {
  return /\b(warm[\s-]?ups?|cool[\s-]?downs?)\b/i.test(String(title || ""));
}

function isLoadedTimedTitle(title) {
  // A hyphen keeps "Carry-over" from matching "carry".
  return /\b(?:sleds?|carries|carry|farmers?|drags?)\b(?!-)/i.test(String(title || ""));
}

function isWeightedVestTitle(title) {
  return /\b(?:weighted|vests?)\b/i.test(String(title || ""));
}

function isUnloadedMobilityTitle(title) {
  return /\b(stretch(?:es)?|mobility|circles?|rolls?|breathing|foam\s*rolls?|cat[-\s]?cows?|dead\s?bugs?|open\s?books?|hip\s*flexors?|pigeon|backward\s*walk(?:ing)?|world'?s\s+greatest|resets?)\b/i.test(String(title || ""));
}

function parseSetRepPrescription(title) {
  const match = String(title || "").match(/(\d+)\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?)\s*(sec|second|seconds|min|minute|minutes)?/i);
  if (!match) return null;
  return {
    sets: match[1],
    reps: match[2].replace(/\s+/g, ""),
    unit: match[3] ? match[3].toLowerCase() : null
  };
}

function durationUnitName(unit) {
  return /^min/i.test(String(unit || "")) ? "min" : "sec";
}

// Use the low end of a prescribed range so Use fills a complete hold without
// treating the top of the range as if it had already been logged.
function parseDurationPrescription(title) {
  const text = String(title || "");
  const range = text.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(sec(?:onds?)?|min(?:utes?)?)\b/i);
  if (range) return { value: range[1], unit: durationUnitName(range[3]) };
  const single = text.match(/(\d+(?:\.\d+)?)\s*(sec(?:onds?)?|min(?:utes?)?)\b/i);
  if (single) return { value: single[1], unit: durationUnitName(single[2]) };
  const cross = parseSetRepPrescription(text);
  if (cross?.unit) {
    const low = String(cross.reps).split(/[-–]/)[0];
    if (low) return { value: low, unit: durationUnitName(cross.unit) };
  }
  return null;
}

function parseRoundPrescription(title) {
  const text = String(title || "");
  const cross = parseSetRepPrescription(text);
  if (cross?.sets) return cross.sets;
  const named = text.match(/(\d+)(?:\s*[-–]\s*\d+)?\s*(?:sets?|rounds?)\b/i);
  if (named) return named[1];
  const times = text.match(/(\d+)\s*[x×]/i);
  return times ? times[1] : null;
}

function parseLoadPrescription(title) {
  const match = String(title || "").match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:lb|lbs|pounds?)\b/i);
  return match ? match[1] : null;
}

function durationFieldsFromSeconds(seconds) {
  const value = Number(seconds || 0);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (value % 60 === 0) return { value: String(value / 60), unit: "min" };
  return { value: String(value), unit: "sec" };
}

function exerciseSupportsDuration(title) {
  return /\b(timer|hold|stretch|plank|walk|warmup|warm-up|cooldown|cool-down|reset|circuit|breathing|mobility|sec|second|seconds|min|minute|minutes)\b/i.test(String(title || ""));
}

// Explicit log_mode always wins, including check. A sets-x-reps prescription or
// loaded work stays loggable even inside a warm-up title. Other warm-ups,
// cool-downs, and unloaded mobility are checkbox rows.
function resolveExerciseLogMode(title, explicitMode) {
  const explicit = normalizeLogMode(explicitMode);
  if (explicit) return explicit;
  if (isCheckOnlyTitle(title)) return "check";
  // Sled, carry, farmer, and drag stay loaded even with a 3xN count.
  // Weighted or vest work yields to a sets×reps prescription.
  if (isLoadedTimedTitle(title)) return "loaded-timed";
  const prescription = parseSetRepPrescription(title);
  if (prescription && !prescription.unit) return "strength";
  if (isWeightedVestTitle(title)) return "loaded-timed";
  if (isWarmupOrCooldown(title) || isUnloadedMobilityTitle(title)) return "check";
  if (!exerciseSupportsDuration(title)) return "strength";
  return "timed";
}

function parseRepRange(title) {
  const text = String(title || "");
  const cross = text.match(/(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*(sec|second|seconds|min|minute|minutes)?/i);
  if (cross && !cross[4]) {
    const low = Number(cross[2]);
    const high = Number(cross[3] || cross[2]);
    return { min: Math.min(low, high), max: Math.max(low, high) };
  }
  const ofRange = text.match(/(\d+)\s*[-–]\s*(\d+)\s*reps?\b/i);
  if (ofRange) return { min: Number(ofRange[1]), max: Number(ofRange[2]) };
  const setsOf = text.match(/\bsets?\s+of\s+(\d+)(?:\s*[-–]\s*(\d+))?/i);
  if (setsOf) {
    const low = Number(setsOf[1]);
    const high = Number(setsOf[2] || setsOf[1]);
    return { min: Math.min(low, high), max: Math.max(low, high) };
  }
  const reps = text.match(/\b(\d+)\s+reps?\b/i);
  if (reps) return { min: Number(reps[1]), max: Number(reps[1]) };
  // "5 slow reps per side" and "8 controlled reps" keep a word between the count and "reps".
  const wordedReps = text.match(/\b(\d+)(?:\s*[-–]\s*(\d+))?\s+(?:[a-z]+\s+){1,3}reps?\b/i);
  if (wordedReps) {
    const low = Number(wordedReps[1]);
    const high = Number(wordedReps[2] || wordedReps[1]);
    return { min: Math.min(low, high), max: Math.max(low, high) };
  }
  return null;
}

function hasExplicitSidedLanguage(title) {
  const text = String(title || "");
  return /\b(?:per|each|every)\s+(?:side|leg|arm|foot|hand)\b/i.test(text)
    || /\b(?:left|right)\s+(?:side|leg|arm)\b/i.test(text);
}

function movementAlternatives(title) {
  const base = baseExerciseTitle(stripSessionLeadIn(title));
  return base.split(/\s+or\s+/i).map((part) => part.trim()).filter(Boolean);
}

function isBilateralCurlTitle(title) {
  const text = String(title || "");
  if (/\b(?:mcgill\s+)?curl[-\s]?ups?\b/i.test(text) || /\bleg\s+curls?\b/i.test(text)) return true;
  return /\b(?:barbell|ez[-\s]?bar|cable|machine)\b/i.test(text)
    && /\bcurls?\b/i.test(text)
    && !/\b(?:dumbbell|db)\b/i.test(text);
}

function isNamedArmRepMovement(title) {
  const text = String(title || "");
  if (!text.trim() || isBilateralCurlTitle(text)) return false;
  if (/\b(?:hammer\s+curls?|(?:dumbbell|db)\s+curls?|alternating\s+curls?|concentration\s+curls?|incline\s+(?:dumbbell\s+|db\s+)?curls?|seated\s+(?:dumbbell\s+)?(?:biceps\s+|hammer\s+)?curls?|biceps\s+curls?|neutral[-\s]?grip\s+curls?)\b/i.test(text)) {
    return true;
  }
  if (/\b(?:(?:single|one)[-\s]?arm\s+)?(?:dumbbell|db)\s+rows?\b/i.test(text)) return true;
  if (/\bchest[-\s]?supported\s+(?:dumbbell|db)\s+rows?\b/i.test(text)) return true;
  if (/\b(?:trap[-\s]?3(?:\s+raises?)?|lower[-\s]?trap\s+raises?|y[-\s]?raises?|lateral\s+raises?|side\s+raises?|rear[-\s]?delt(?:oid)?\s+raises?)\b/i.test(text)) {
    return true;
  }
  if (/\b(?:glute|hip|donkey|leg)\s+kickbacks?\b/i.test(text)) return false;
  return /\b(?:triceps|dumbbell|db)\s+kickbacks?\b/i.test(text);
}

function isNamedUnilateralMovement(title) {
  const text = String(title || "");
  if (!text.trim()) return false;
  if (/\b(?:unilateral|single[-\s]?leg|single[-\s]?arm|one[-\s]?arm|one[-\s]?leg|pistols?)\b/i.test(text)) return true;
  if (/\b(?:split\s+squats?|lunges?|step[-\s]?ups?|bulgarian|rear[-\s]?foot\s+elevated|bird[-\s]?dogs?|dead\s?bugs?|suitcase(?:\s+carr(?:y|ies))?|side\s+planks?|copenhagen|pallof)\b/i.test(text)) {
    return true;
  }
  return isNamedArmRepMovement(text);
}

function isUnilateralExercise(title) {
  const text = String(title || "");
  if (!text.trim()) return false;
  if (hasExplicitSidedLanguage(text)) return true;
  const alternatives = movementAlternatives(text);
  // "T-bar row or chest-supported dumbbell row" stays bilateral until the
  // logged movement is the dumbbell-row alternative.
  if (alternatives.length > 1) return alternatives.every((clause) => isNamedUnilateralMovement(clause));
  return isNamedUnilateralMovement(text);
}

function unilateralSideUnit(title) {
  const text = String(title || "");
  if (/\b(?:per|each|every)\s+legs?\b/i.test(text) || /\b(?:step[-\s]?ups?|lunges?|split\s+squats?|single[-\s]?leg|one[-\s]?leg|pistols?)\b/i.test(text)) {
    return "leg";
  }
  if (/\b(?:per|each|every)\s+arms?\b/i.test(text) || /\b(?:single|one)[-\s]?arm\b/i.test(text)) {
    return "arm";
  }
  if (/\b(?:per|each|every)\s+sides?\b/i.test(text)) return "side";
  const alternatives = movementAlternatives(text);
  if (alternatives.length > 1) {
    if (alternatives.every((clause) => isNamedArmRepMovement(clause))) return "arm";
  } else if (isNamedArmRepMovement(text)) {
    return "arm";
  }
  return "side";
}

function movementTitleKey(title) {
  return normalizeIdentityText(baseExerciseTitle(stripSessionLeadIn(title)));
}

// Judge the movement actually being logged. A swapped selector title wins over
// the prescription name, while "per side" language stays attached when the
// selected movement is still the prescribed one.
function sidednessTitle({ prescriptionTitle, selectedTitle } = {}) {
  const prescribed = String(prescriptionTitle || "").trim();
  const selected = String(selectedTitle || "").trim();
  if (!selected) return prescribed;
  if (!prescribed) return selected;
  if (movementTitleKey(selected) === movementTitleKey(prescribed)) {
    return `${prescribed} ${selected}`.trim();
  }
  return selected;
}

function unilateralRepsLabel(title) {
  return isUnilateralExercise(title) ? `reps / ${unilateralSideUnit(title)}` : "reps";
}

function formatLoggedReps(reps, title) {
  if (reps === undefined || reps === null || reps === "") return null;
  if (!isUnilateralExercise(title)) return `${reps} reps`;
  return `${reps} reps/${unilateralSideUnit(title)}`;
}

function exerciseVolumeFormulaText(title) {
  if (!isUnilateralExercise(title)) return "Total weight moved: total weight x sets x reps.";
  return `Total weight moved: total weight x sets x reps per ${unilateralSideUnit(title)}.`;
}

function parseRpeTarget(title) {
  const match = String(title || "").match(/\brpe\s*(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?/i);
  if (!match) return null;
  const low = Number(match[1]);
  const high = Number(match[2] || match[1]);
  return { min: Math.min(low, high), max: Math.max(low, high) };
}

function loggedNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function titleLooksBodyweight(title) {
  const text = String(title || "");
  if (/\bbody[\s-]?weight\b/i.test(text)) return true;
  return /\b(?:pull[-\s]?ups?|chin[-\s]?ups?|push[-\s]?ups?|dips?|tibialis(?:\s+raises?)?|back\s+extensions?|inverted\s+rows?|nordics?(?:\s+curls?)?|muscle[-\s]?ups?)\b/i.test(text);
}

// Bodyweight work is complete from sets and reps. A previous loaded session
// still asks for pounds, even when the prescription mentioned bodyweight.
function strengthWeightOptional(title, previousLog) {
  const previousWeight = loggedNumber(previousLog?.weight_lbs);
  if (previousWeight !== null && previousWeight > 0) return false;
  if (previousWeight === 0) return true;
  return titleLooksBodyweight(title);
}

function prefillFromLog(log, title) {
  if (!log || typeof log !== "object") return null;
  const prefill = {};
  const weight = loggedNumber(log.weight_lbs);
  if (weight !== null && weight >= 0) prefill.weight_lbs = String(weight);
  for (const field of ["sets", "reps"]) {
    const number = loggedNumber(log[field]);
    if (number !== null && number > 0) prefill[field] = String(number);
  }
  const duration = loggedNumber(log.duration_seconds);
  if (duration !== null && duration > 0) prefill.duration_seconds = String(duration);
  // Older bodyweight logs stored a blank weight. Suggest 0 lb so Use can
  // accept a complete set of fields instead of leaving total lb empty.
  if (prefill.weight_lbs === undefined
      && (prefill.sets || prefill.reps)
      && strengthWeightOptional(title || log.title, log)) {
    prefill.weight_lbs = "0";
  }
  return Object.keys(prefill).length ? prefill : null;
}

function logHasStrengthData(log) {
  return Boolean(prefillFromLog(log));
}

function previousStrengthSession({ history, activity, title, glossary } = {}) {
  const key = exerciseIdentityKey(title, glossary);
  if (!key) return null;
  const activityId = activity?.activity_id;
  const activityDate = activity?.date || "";
  const matches = [];
  for (const item of history || []) {
    if (!item || item.activity_id === activityId) continue;
    if (activityDate && item.date && item.date > activityDate) continue;
    const logs = item.exercise_logs || {};
    const subtasks = item.subtasks || [];
    for (const [exerciseId, log] of Object.entries(logs)) {
      if (!logHasStrengthData(log)) continue;
      const subtask = subtasks.find((entry) => entry.subtask_id === exerciseId);
      const loggedTitle = String(log?.title || "").trim();
      const prescribedTitle = String(subtask?.title || "").trim();
      // The selector stores the movement they actually performed on log.title.
      // The subtask title stays the original prescription, so it is only a fallback.
      const identityTitle = loggedTitle || prescribedTitle;
      if (exerciseIdentityKey(identityTitle, glossary) !== key) continue;
      const sameMovement = !loggedTitle || !prescribedTitle
        || exerciseIdentityKey(loggedTitle, glossary) === exerciseIdentityKey(prescribedTitle, glossary);
      matches.push({
        activity_id: item.activity_id,
        date: item.date || "",
        updated_at: log.updated_at || "",
        log,
        prescriptionTitle: sameMovement ? (prescribedTitle || loggedTitle) : loggedTitle,
        feedback: item.feedback || null
      });
    }
  }
  matches.sort((a, b) => String(b.date).localeCompare(String(a.date))
    || String(b.updated_at).localeCompare(String(a.updated_at)));
  return matches[0] || null;
}

function progressionCue({ previous, prescriptionTitle, explicit } = {}) {
  const planned = normalizeProgression(explicit);
  if (planned) {
    const reason = {
      up: "This plan says to increase the load.",
      hold: "This plan says to keep the same load.",
      down: "This plan says to decrease the load."
    }[planned];
    return { direction: planned, source: "plan", reason };
  }
  if (!previous?.log) return null;

  const reps = Number(previous.log.reps);
  const hasReps = Number.isFinite(reps) && reps > 0;
  const range = parseRepRange(previous.prescriptionTitle) || parseRepRange(prescriptionTitle);
  const feedback = previous.feedback || {};
  const difficulty = Number(feedback.difficulty ?? feedback.rpe);
  const backPain = Number(feedback.back_pain);
  const rpe = parseRpeTarget(previous.prescriptionTitle) || parseRpeTarget(prescriptionTitle);
  const hasDifficulty = Number.isFinite(difficulty);
  const pain = Number.isFinite(backPain) && backPain > 0;
  const missed = Boolean(hasReps && range && reps < range.min);
  const topped = Boolean(hasReps && range && reps >= range.max);
  const aboveTarget = Boolean(hasDifficulty && rpe && difficulty > rpe.max);
  const highDifficulty = Boolean((hasDifficulty && difficulty >= 8) || aboveTarget);
  const lowDifficulty = Boolean(hasDifficulty && difficulty <= 6 && !aboveTarget);

  if (pain) {
    return { direction: "down", source: "history", reason: "Last session logged back pain." };
  }
  if (missed) {
    return { direction: "down", source: "history", reason: "Last session missed the rep range." };
  }
  if (highDifficulty) {
    return { direction: "down", source: "history", reason: "Last session felt harder than intended." };
  }
  if (topped && lowDifficulty) {
    return {
      direction: "up",
      source: "history",
      reason: "Last session hit the top of the rep range at low difficulty."
    };
  }
  return { direction: "hold", source: "history", reason: "Last session was on target. Keep the same load." };
}

// A session with no movement rows is logged as one entry. Its title often names
// the session ("Mobility") rather than a single drill, so it keeps a logging
// mode instead of collapsing to a checkbox.
function sessionLogMode(title, explicitMode) {
  const explicit = normalizeLogMode(explicitMode);
  if (explicit === "strength" || explicit === "timed" || explicit === "loaded-timed") return explicit;
  const prescription = parseSetRepPrescription(title);
  if (prescription && !prescription.unit) return "strength";
  if (!exerciseSupportsDuration(title)) return "strength";
  if (isLoadedTimedTitle(title) || isWeightedVestTitle(title)) return "loaded-timed";
  return "timed";
}

function exerciseGuidance({ history, activity, title, explicitMode, progression, glossary, suppressPrefill } = {}) {
  const mode = resolveExerciseLogMode(title, explicitMode);
  if (mode === "check") return { mode, prefill: null, cue: null };
  const previous = previousStrengthSession({ history, activity, title, glossary });
  const prefill = suppressPrefill ? null : prefillFromLog(previous?.log, title);
  if (mode !== "strength") return { mode, prefill, cue: null, previous };
  const cue = progressionCue({ previous, prescriptionTitle: title, explicit: progression });
  return { mode, prefill, cue, previous };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    baseExerciseTitle,
    exerciseTargetCue,
    exerciseIdentityKey,
    normalizeLogMode,
    normalizeProgression,
    resolveExerciseLogMode,
    sessionLogMode,
    parseSetRepPrescription,
    parseDurationPrescription,
    parseRoundPrescription,
    parseLoadPrescription,
    durationFieldsFromSeconds,
    parseRepRange,
    parseRpeTarget,
    isUnilateralExercise,
    unilateralSideUnit,
    unilateralRepsLabel,
    formatLoggedReps,
    exerciseVolumeFormulaText,
    sidednessTitle,
    prefillFromLog,
    previousStrengthSession,
    progressionCue,
    exerciseGuidance,
    titleLooksBodyweight,
    strengthWeightOptional
  };
}
