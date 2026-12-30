const test = require("node:test");
const assert = require("node:assert/strict");
const {
  exerciseTargetCue,
  resolveExerciseLogMode,
  exerciseIdentityKey,
  previousStrengthSession,
  prefillFromLog,
  progressionCue,
  normalizeProgression,
  parseRepRange,
  parseDurationPrescription,
  parseRoundPrescription,
  parseLoadPrescription,
  durationFieldsFromSeconds,
  exerciseGuidance,
  isUnilateralExercise,
  unilateralRepsLabel,
  unilateralSideUnit,
  formatLoggedReps,
  sidednessTitle,
  exerciseVolumeFormulaText,
  titleLooksBodyweight,
  strengthWeightOptional
} = require("../exercise-guidance");

test("compact targets preserve ranges, load and sidedness without repeating the name", () => {
  assert.equal(exerciseTargetCue("Seated biceps curl — 2 sets of 10 reps at about 65 lb"), "2 × 10 reps at about 65 lb");
  assert.equal(exerciseTargetCue("Tibialis raise — 3 between-set bouts of 15-20 reps"), "3 between-set bouts of 15–20 reps");
  assert.equal(exerciseTargetCue("Side plank 2x20 sec each side"), "2x20 sec each side");
  assert.equal(exerciseTargetCue("Suitcase hold (anti-rotation) — 2 sets of 25-30 seconds per side at about 35-50 lb; or slow march"),
    "2 × 25–30 sec per side at about 35–50 lb");
  assert.equal(exerciseTargetCue("Wall sit – 2 minutes"), "2 min");
  assert.equal(exerciseTargetCue("Side plank"), "");
});

test("check mode is the default for warm-ups, cool-downs, and unloaded mobility", () => {
  assert.equal(resolveExerciseLogMode("Warm-up: backward walking — 60 seconds"), "check");
  assert.equal(resolveExerciseLogMode("Warm-up: shoulder circles — 30 seconds"), "check");
  assert.equal(resolveExerciseLogMode("WARM-UP: BODYWEIGHT SQUAT — 1 SET OF 8 EASY REPS"), "check");
  assert.equal(resolveExerciseLogMode("Cool-down: supine hamstring stretch — 30 seconds per side"), "check");
  assert.equal(resolveExerciseLogMode("Couch stretch — 45 sec each side"), "check");
  assert.equal(resolveExerciseLogMode("Log difficulty and back pain"), "check");
});

test("explicit logging modes and real strength or loaded work stay loggable", () => {
  assert.equal(resolveExerciseLogMode("Warmup: bodyweight squat — 3x10", "strength"), "strength");
  assert.equal(resolveExerciseLogMode("Couch stretch — 45 sec each side", "timed"), "timed");
  assert.equal(resolveExerciseLogMode("Plank hold", "timed"), "timed");
  assert.equal(resolveExerciseLogMode("Plank hold"), "timed");
  assert.equal(resolveExerciseLogMode("Side plank 2x20 sec each side"), "timed");
  assert.equal(resolveExerciseLogMode("Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)"), "strength");
  assert.equal(resolveExerciseLogMode("Horizontal press 3x8-10"), "strength");
  assert.equal(resolveExerciseLogMode("Farmer carry — 40 seconds"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Farmer carry 3x40"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Sled push 4x20 yd"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Sled push", "loaded-timed"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Backward walk or sled 5 minutes"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Warmup: squat — 3x10"), "strength");
  assert.equal(resolveExerciseLogMode("Warm-up: weighted vest walk — 5 minutes"), "loaded-timed");
  assert.equal(resolveExerciseLogMode("Weighted squat 3x10"), "strength");
  assert.equal(resolveExerciseLogMode("Weighted pull-up 3x8"), "strength");
  assert.equal(resolveExerciseLogMode("Weighted sit-up 3x12"), "strength");
  assert.equal(resolveExerciseLogMode("Carry-over 3x10"), "strength");
});

const glossary = [{
  glossary_id: "back-squat",
  canonical_name: "Back squat",
  aliases: ["Barbell back squat"]
}];

function session({ id, date, title, log, feedback, exerciseId = "squat" }) {
  return {
    activity_id: id,
    date,
    subtasks: [{ subtask_id: exerciseId, title }],
    exercise_logs: { [exerciseId]: { ...log, updated_at: log.updated_at || `${date}T12:00:00Z` } },
    feedback
  };
}

test("prefill lookup matches glossary identity and the most recent earlier session", () => {
  const today = { activity_id: "today", date: "2026-11-16" };
  const history = [
    session({
      id: "older",
      date: "2026-11-02",
      title: "Back squat — 3x8",
      log: { weight_lbs: 95, sets: 3, reps: 8, updated_at: "2026-11-02T12:00:00Z" }
    }),
    session({
      id: "newer",
      date: "2026-11-09",
      title: "Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)",
      log: { title: "Back squat", weight_lbs: 135, sets: 3, reps: 8, updated_at: "2026-11-09T12:00:00Z" },
      feedback: { difficulty: 4, back_pain: 0 }
    }),
    session({
      id: "future",
      date: "2026-11-23",
      title: "Barbell back squat — 3x8",
      log: { weight_lbs: 185, sets: 3, reps: 5 }
    }),
    session({
      id: "curl",
      date: "2026-11-12",
      title: "Curl — 3x10",
      exerciseId: "curl",
      log: { weight_lbs: 40, sets: 3, reps: 10 }
    }),
    session({
      id: "today",
      date: "2026-11-16",
      title: "Barbell back squat — 3 sets of 8 reps",
      log: { weight_lbs: 155, sets: 3, reps: 8 }
    })
  ];

  assert.equal(
    exerciseIdentityKey("Barbell back squat — 3 sets of 8 reps", glossary),
    exerciseIdentityKey("Back squat", glossary)
  );
  assert.notEqual(
    exerciseIdentityKey("Front squat — 3x8"),
    exerciseIdentityKey("Back squat — 3x8")
  );

  const previous = previousStrengthSession({
    history,
    activity: today,
    title: "Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)",
    glossary
  });
  assert.equal(previous.activity_id, "newer");
  assert.equal(previous.prescriptionTitle, "Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)");
  assert.deepEqual(prefillFromLog(previous.log), { weight_lbs: "135", sets: "3", reps: "8" });
  assert.equal(previousStrengthSession({
    history,
    activity: today,
    title: "Bird-dog — 2 between-set bouts",
    glossary
  }), null);

  const swapped = session({
    id: "swap",
    date: "2026-11-10",
    title: "Bench press — 3x8",
    exerciseId: "press",
    log: { title: "Push-up", sets: 3, reps: 12 }
  });
  const withSwap = [...history, swapped];
  assert.equal(previousStrengthSession({
    history: withSwap,
    activity: today,
    title: "Bench press — 3x8"
  })?.activity_id, undefined);
  const pushups = previousStrengthSession({
    history: withSwap,
    activity: today,
    title: "Push-up"
  });
  assert.equal(pushups.activity_id, "swap");
  assert.equal(pushups.prescriptionTitle, "Push-up");
});

test("the load arrow follows the last session, and a plan override wins", () => {
  const easyTop = {
    log: { reps: 8 },
    prescriptionTitle: "Barbell back squat — 3 sets of 8 reps at a moderate load (RPE 6)",
    feedback: { difficulty: 4, back_pain: 0 }
  };
  assert.equal(progressionCue({ previous: easyTop }).direction, "up");
  assert.match(progressionCue({ previous: easyTop }).reason, /top of the rep range/i);

  const missed = { ...easyTop, log: { reps: 6 }, feedback: { difficulty: 4, back_pain: 0 } };
  assert.equal(progressionCue({ previous: missed }).direction, "down");
  assert.match(progressionCue({ previous: missed }).reason, /missed the rep range/i);

  const hard = { ...easyTop, feedback: { difficulty: 9, back_pain: 0 } };
  assert.equal(progressionCue({ previous: hard }).direction, "down");

  const painful = { ...easyTop, feedback: { difficulty: 4, back_pain: 3 } };
  assert.equal(progressionCue({ previous: painful }).direction, "down");
  assert.match(progressionCue({ previous: painful }).reason, /back pain/i);

  const middle = {
    log: { reps: 7 },
    prescriptionTitle: "Squat — 3x6-8",
    feedback: { difficulty: 5, back_pain: 0 }
  };
  assert.equal(progressionCue({ previous: middle }).direction, "hold");

  const noDifficulty = { ...easyTop, feedback: { back_pain: 0 } };
  assert.equal(progressionCue({ previous: noDifficulty }).direction, "hold");

  assert.equal(progressionCue({ previous: easyTop, explicit: "down" }).direction, "down");
  assert.equal(progressionCue({ previous: easyTop, explicit: "down" }).source, "plan");
  assert.equal(progressionCue({ previous: null }), null);
  assert.equal(progressionCue({ previous: null, explicit: "up" }).direction, "up");
  assert.equal(normalizeProgression("up"), "up");
  assert.equal(normalizeProgression(["up"]), undefined);
  assert.equal(normalizeProgression(1), undefined);
  assert.equal(prefillFromLog(null), null);
  assert.deepEqual(prefillFromLog({ duration_seconds: 60 }), { duration_seconds: "60" });
});

test("timed last sessions keep duration and rounds for the next suggestion", () => {
  assert.deepEqual(parseDurationPrescription("Side plank — 2 x 15-20 sec per side"), { value: "15", unit: "sec" });
  assert.deepEqual(parseDurationPrescription("Plank hold — 2 x 30 sec"), { value: "30", unit: "sec" });
  assert.deepEqual(parseDurationPrescription("Wall sit — 2 minutes"), { value: "2", unit: "min" });
  assert.equal(parseRoundPrescription("Side plank — 2 x 15-20 sec per side"), "2");
  assert.equal(parseRoundPrescription("Wall sit — 2 minutes"), null);
  assert.equal(parseLoadPrescription("Suitcase hold — 25-30 seconds per side at about 35-50 lb"), "35");
  assert.deepEqual(durationFieldsFromSeconds(20), { value: "20", unit: "sec" });
  assert.deepEqual(durationFieldsFromSeconds(120), { value: "2", unit: "min" });
  assert.deepEqual(
    prefillFromLog({ duration_seconds: 20, sets: 2 }, "Side plank — 2 x 15-20 sec per side"),
    { sets: "2", duration_seconds: "20" }
  );

  const history = [{
    activity_id: "prev-core",
    date: "2026-12-23",
    subtasks: [
      { subtask_id: "prev-side", title: "Side plank — 2 x 15-20 sec per side" },
      { subtask_id: "prev-hold", title: "Hollow hold — 30 sec" }
    ],
    exercise_logs: {
      "prev-side": { title: "Side plank", sets: 2, duration_seconds: null },
      "prev-hold": { title: "Hollow hold", duration_seconds: 30 }
    }
  }];
  const today = { activity_id: "today-core", date: "2026-12-30" };
  const side = exerciseGuidance({
    history,
    activity: today,
    title: "Side plank — 2 x 15-20 sec per side",
    explicitMode: "timed"
  });
  assert.equal(side.mode, "timed");
  assert.deepEqual(side.prefill, { sets: "2" });
  assert.equal(side.previous.log.duration_seconds, null);

  const hold = exerciseGuidance({
    history,
    activity: today,
    title: "Hollow hold — 30 sec",
    explicitMode: "timed"
  });
  assert.deepEqual(hold.prefill, { duration_seconds: "30" });
});

test("bodyweight last sessions prefill 0 lb and keep weighted work requiring load", () => {
  assert.deepEqual(
    prefillFromLog({ weight_lbs: 0, sets: 2, reps: 20 }, "Tibialis raise — 3 between-set bouts of 15-20 reps"),
    { weight_lbs: "0", sets: "2", reps: "20" }
  );
  assert.deepEqual(
    prefillFromLog({ weight_lbs: null, sets: 3, reps: 15 }, "Pull-ups — 2-3 sets of 10-12 reps, bodyweight"),
    { weight_lbs: "0", sets: "3", reps: "15" }
  );
  assert.deepEqual(
    prefillFromLog({ weight_lbs: null, sets: 3, reps: 8 }, "Barbell back squat — 3 sets of 8 reps"),
    { sets: "3", reps: "8" }
  );
  assert.equal(titleLooksBodyweight("Tibialis raise — 3 between-set bouts of 15-20 reps"), true);
  assert.equal(titleLooksBodyweight("Pull-ups — 2-3 sets of 10-12 reps, bodyweight"), true);
  assert.equal(titleLooksBodyweight("Barbell back squat — 3 sets of 8 reps"), false);
  assert.equal(strengthWeightOptional("Tibialis raise", { weight_lbs: 0, sets: 2, reps: 20 }), true);
  assert.equal(strengthWeightOptional("Pull-ups", { weight_lbs: null, sets: 3, reps: 15 }), true);
  assert.equal(strengthWeightOptional("Barbell back squat", { weight_lbs: 135, sets: 3, reps: 8 }), false);
  assert.equal(strengthWeightOptional("Step-ups — bodyweight, low box", { weight_lbs: 70, sets: 2, reps: 10 }), false);
  assert.equal(strengthWeightOptional("Barbell back squat", { weight_lbs: null, sets: 3, reps: 8 }), false);
});

test("sided prescriptions are detected and labeled as per-side reps", () => {
  assert.equal(isUnilateralExercise("Dead bug — 2 between-set bouts of 5 slow reps per side"), true);
  assert.equal(isUnilateralExercise("Step-ups — 2 sets of 8 reps per leg, bodyweight, low box"), true);
  assert.equal(isUnilateralExercise("Bird-dog — 2 between-set bouts of 5 controlled reps per side"), true);
  assert.equal(isUnilateralExercise("ATG split squat — 2x8"), true);
  assert.equal(isUnilateralExercise("Barbell back squat — 3 sets of 8 reps"), false);
  assert.equal(isUnilateralExercise("Incline dumbbell press — 2 sets of 10 reps"), false);
  assert.equal(unilateralRepsLabel("Dead bug — 5 slow reps per side"), "reps / side");
  assert.equal(unilateralRepsLabel("Step-ups — 8 reps per leg"), "reps / leg");
  assert.equal(unilateralRepsLabel("Barbell back squat — 3x8"), "reps");
  assert.equal(formatLoggedReps(5, "Dead bug — 5 reps per side"), "5 reps/side");
  assert.equal(formatLoggedReps(8, "Step-ups — 8 reps per leg"), "8 reps/leg");
  assert.equal(formatLoggedReps(8, "Barbell back squat"), "8 reps");
  assert.deepEqual(parseRepRange("Dead bug — 2 between-set bouts of 5 slow reps per side"), { min: 5, max: 5 });
  assert.deepEqual(parseRepRange("Step-ups — 2 sets of 8 reps per leg, bodyweight, low box"), { min: 8, max: 8 });
  assert.deepEqual(parseRepRange("Bird-dog — 2 rounds of 5 controlled reps per side"), { min: 5, max: 5 });
});

test("two-arm dumbbell and raise work is labeled per arm even without per-side wording", () => {
  const perArm = [
    "Seated hammer curl — 2 sets of 10-12 reps at about 30-35 lb",
    "Hammer curl 3x10-15",
    "Seated biceps curl — 2 sets of 10 reps at about 65 lb",
    "Biceps curl 3x10-15",
    "Dumbbell curl",
    "Alternating curl — 3x10",
    "Incline dumbbell curl",
    "Neutral-grip curl",
    "Concentration curl",
    "Dumbbell row",
    "Chest-supported dumbbell row",
    "Single-arm dumbbell row",
    "Trap-3 raise",
    "Lateral raise 3x12-20",
    "One-arm Y raise",
    "Triceps kickback",
    "Dumbbell kickback"
  ];
  for (const title of perArm) {
    assert.equal(isUnilateralExercise(title), true, title);
    assert.equal(unilateralRepsLabel(title), "reps / arm", title);
    assert.equal(unilateralSideUnit(title), "arm", title);
    assert.equal(formatLoggedReps(12, title), "12 reps/arm", title);
    assert.match(exerciseVolumeFormulaText(title), /reps per arm/, title);
  }

  assert.equal(unilateralRepsLabel("Trap-3 raise — 2 between-set bouts of 8-10 light reps per side"), "reps / side");
  assert.equal(formatLoggedReps(8, "Trap-3 raise — 8-10 light reps per side"), "8 reps/side");
});

test("bilateral barbell, machine, and bodyweight moves keep plain reps", () => {
  const plain = [
    "Barbell back squat — 3 sets of 8 reps",
    "Barbell bench press — 2 sets of 8-10 reps",
    "Bench dips — 2 sets of 8 bodyweight reps",
    "Pull-ups — 2 controlled sets of about 10 reps",
    "T-bar row",
    "T-bar row (rack landmine) or chest-supported dumbbell row — 2 sets of 8-10 reps at about 120 lb (T-bar)",
    "Chest-supported row 3x10-12",
    "Incline dumbbell press — 2 sets of 10 reps",
    "Goblet squat — 2 sets of 10 reps at about 55 lb",
    "Barbell curl — 3x10",
    "EZ-bar curl",
    "Cable curl",
    "McGill curl-up 2x6",
    "Leg curl 3x10",
    "Tibialis raise — 2 between-set bouts of 15 reps",
    "Calf raise 2x15",
    "Triceps pressdown — 2 sets of 10-12 reps",
    "Curl — 3x10",
    "Glute kickback — 3x12",
    "Cable glute kickbacks — 3x12",
    "Donkey kickback",
    "Hip kickback",
    "Kickback"
  ];
  for (const title of plain) {
    assert.equal(isUnilateralExercise(title), false, title);
    assert.equal(unilateralRepsLabel(title), "reps", title);
    assert.equal(formatLoggedReps(10, title), "10 reps", title);
  }
});

test("sidedness follows the logged movement when a prescription lists a swap", () => {
  assert.equal(
    unilateralRepsLabel(sidednessTitle({
      prescriptionTitle: "T-bar row (rack landmine) or chest-supported dumbbell row — 2 sets of 8-10 reps",
      selectedTitle: "T-bar row (rack landmine) or chest-supported dumbbell row"
    })),
    "reps"
  );
  assert.equal(
    unilateralRepsLabel(sidednessTitle({
      prescriptionTitle: "T-bar row (rack landmine) or chest-supported dumbbell row — 2 sets of 8-10 reps",
      selectedTitle: "Chest-supported dumbbell row"
    })),
    "reps / arm"
  );
  assert.equal(
    unilateralRepsLabel(sidednessTitle({
      prescriptionTitle: "Barbell curl — 3x10",
      selectedTitle: "Dumbbell curl"
    })),
    "reps / arm"
  );
  assert.equal(
    unilateralRepsLabel(sidednessTitle({
      prescriptionTitle: "Seated hammer curl — 2 sets of 10-12 reps at about 30-35 lb",
      selectedTitle: "Seated hammer curl"
    })),
    "reps / arm"
  );
  assert.equal(
    formatLoggedReps(15, sidednessTitle({
      prescriptionTitle: "Seated hammer curl — 2 sets of 10-12 reps at about 30-35 lb",
      selectedTitle: "Seated hammer curl"
    })),
    "15 reps/arm"
  );
});
