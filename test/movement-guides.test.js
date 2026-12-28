const test = require("node:test");
const assert = require("node:assert/strict");
const { movementGuideFor, listMovementGuides } = require("../movement-guides");

const LIBRARY_TITLES = [
  "Back extension",
  "Backward walking",
  "Barbell back squat",
  "Barbell bench press",
  "Bench dips",
  "Bird-dog",
  "Bodyweight squat",
  "Child's pose",
  "Goblet squat",
  "Half-kneeling hip-flexor stretch",
  "Hammer curl",
  "Incline dumbbell press",
  "March on the spot",
  "Pull-ups",
  "Push-up",
  "Relaxed breathing",
  "Seated biceps curl",
  "Seated good morning",
  "Shoulder circles",
  "Standing cable crunch",
  "Step-up",
  "Supine hamstring stretch",
  "Supported ATG split squat",
  "Supported elephant walk",
  "Supported pigeon stretch",
  "T-bar row",
  "Tibialis raise",
  "Trap-3 raise",
  "Triceps pressdown",
  "Warm-up: incline push-up — 1 set of 6-8 easy reps",
  "Romanian deadlift — 2-3 sets of 8 reps at about 135 lb",
  "Seated dumbbell shoulder press — 2-3 sets of 8-10 reps at about 70 lb",
  "Seated low-pulley cable row — 2-3 sets of 8-12 reps at about 90 lb",
  "Overhead dumbbell triceps extension — 2-3 sets of 10-12 reps at about 30 lb",
  "Dead bug — 2 sets of 5 slow reps per side",
  "Side plank — 2 sets of 15-20 seconds per side",
  "Suitcase hold (anti-rotation) — 2 sets of 25-30 seconds per side",
  "Suitcase carry (anti-rotation) — 2 carries of about 30-40 yards per side",
  "Cable crunch (kneeling) — 2-3 sets of 12 reps, moderate weight",
  "Plank shoulder taps — 1-2 sets of 8 reps per side, bodyweight",
  "Seated hammer curl — 2-3 sets of 10-12 reps at about 35 lb",
  "T-bar row (rack landmine) or chest-supported dumbbell row — 2-3 sets of 8-10 reps",
  "Trap-3 raise — 3 between-set bouts of 8-10 light reps per side at about 30 lb",
  "Easy Run 2-2.5 mi (outdoors preferred)",
  "Horizontal press 3x8-10",
  "Chest-supported row 3x10-12",
  "McGill curl-up 2x6",
  "Calf raise 2x15",
  "Couch stretch 1 min each side",
  "Lateral raise 3x12-20"
];

test("every library movement gets a specific two-frame guide and short cues", () => {
  const ids = new Set();
  for (const title of LIBRARY_TITLES) {
    const guide = movementGuideFor(title);
    assert.equal(guide.specific, true, title);
    assert.ok(guide.id, title);
    assert.equal(guide.cues.length >= 2 && guide.cues.length <= 3, true, title);
    for (const cue of guide.cues) {
      assert.ok(cue.label, title);
      assert.ok(cue.text.length <= 42, `${title}: ${cue.text}`);
    }
    assert.match(guide.svg, /<svg[\s\S]*Start[\s\S]*<\/svg>/);
    assert.match(guide.svg, new RegExp(guide.peakLabel || "Peak"));
    assert.equal(guide.svg.includes("http"), false, title);
    ids.add(guide.id);
  }
  assert.ok(ids.size >= 30);
});

test("Trap-3 raise guide is exercise-specific and scannable", () => {
  const guide = movementGuideFor("Trap-3 raise — 3 between-set bouts of 8-10 light reps per side at about 30 lb");
  assert.equal(guide.id, "trap-3-raise");
  assert.deepEqual(guide.cues.map((cue) => cue.label), ["Setup", "Motion", "Cue"]);
  assert.match(guide.cues[1].text, /Y/);
  assert.match(guide.svg, /Trap-3 raise|start and peak/i);
});

test("guide catalog covers the durable glossary names", () => {
  const names = new Set(listMovementGuides().flatMap((guide) => guide.names.map((name) => name.toLowerCase())));
  for (const title of [
    "trap-3 raise",
    "supported atg split squat",
    "seated biceps curl",
    "tibialis raise",
    "t-bar row"
  ]) {
    assert.equal(names.has(title), true, title);
  }
});
