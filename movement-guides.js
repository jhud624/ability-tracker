// Quick visual form guides for the ? movement sheet.
// Bundled SVG diagrams load offline and stay exercise-specific.
(function (root) {

function normalizeGuideText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stripGuideLeadIn(title) {
  return String(title || "").replace(/^\s*(?:warm[\s-]?up|cool[\s-]?down)\s*:\s*/i, "");
}

function baseGuideTitle(title) {
  return stripGuideLeadIn(title)
    .split(/\s+[—–-]\s+/)[0]
    .replace(/\b\d+\s*[xX×]\s*\d+.*$/g, "")
    .replace(/\b\d+\s*(min|minute|minutes|sec|second|seconds)\b.*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

const INK = "#efe8d8";
const MUTED = "#b7b09f";
const ACCENT = "#e8402c";
const GEAR = "#8a8478";
const FLOOR = "#2c2c30";
const FRAME_BG = "#101012";

function n(value) {
  return Number(value).toFixed(1).replace(/\.0$/, "");
}

function capsule(a, b, width, fill) {
  return `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="${fill}" stroke-width="${n(width)}" stroke-linecap="round"/>`;
}

function disc(p, r, fill) {
  return `<circle cx="${n(p[0])}" cy="${n(p[1])}" r="${n(r)}" fill="${fill}"/>`;
}

function rect(x, y, w, h, fill, rx = 2) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}" fill="${fill}"/>`;
}

function poly(points, fill) {
  return `<polygon points="${points.map((p) => `${n(p[0])},${n(p[1])}`).join(" ")}" fill="${fill}"/>`;
}

function dumbbell(p, angle = 0) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad) * 7;
  const dy = Math.sin(rad) * 7;
  return [
    capsule([p[0] - dx, p[1] - dy], [p[0] + dx, p[1] + dy], 3.2, ACCENT),
    disc([p[0] - dx, p[1] - dy], 3.4, ACCENT),
    disc([p[0] + dx, p[1] + dy], 3.4, ACCENT)
  ].join("");
}

function barbell(p, angle = 0, length = 28) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad) * length;
  const dy = Math.sin(rad) * length;
  return [
    capsule([p[0] - dx, p[1] - dy], [p[0] + dx, p[1] + dy], 3.4, ACCENT),
    rect(p[0] - dx - 3, p[1] - dy - 7, 6, 14, ACCENT, 1),
    rect(p[0] + dx - 3, p[1] + dy - 7, 6, 14, ACCENT, 1)
  ].join("");
}

function drawGear(items = []) {
  return items.map((item) => {
    if (item.type === "floor") return rect(8, item.y || 148, 124, 4, FLOOR, 1);
    if (item.type === "bench") {
      const y = item.y;
      const x = item.x;
      const w = item.w;
      const h = item.h || 8;
      return [
        rect(x, y, w, h, GEAR, 2),
        rect(x + 6, y + h, 5, item.leg || 28, GEAR, 1),
        rect(x + w - 11, y + h, 5, item.leg || 28, GEAR, 1)
      ].join("");
    }
    if (item.type === "incline") {
      return poly([[item.x, item.y + 36], [item.x + 18, item.y], [item.x + 78, item.y + 18], [item.x + 70, item.y + 52]], GEAR);
    }
    if (item.type === "box") return rect(item.x, item.y, item.w, item.h, GEAR, 2);
    if (item.type === "wall") return rect(item.x, 18, 7, 130, GEAR, 1);
    if (item.type === "bar") return capsule([item.x1, item.y], [item.x2, item.y], 4, GEAR);
    if (item.type === "rack") {
      return [
        rect(item.x, 28, 6, 120, GEAR, 1),
        rect(item.x + 46, 28, 6, 120, GEAR, 1),
        capsule([item.x, item.y], [item.x + 52, item.y], 4, GEAR)
      ].join("");
    }
    if (item.type === "cable") {
      return [
        rect(item.x, 16, 8, 132, GEAR, 1),
        capsule([item.x + 4, item.y], item.to, 2, ACCENT)
      ].join("");
    }
    if (item.type === "landmine") {
      return [
        disc(item.anchor, 4, GEAR),
        capsule(item.anchor, item.end, 3.2, ACCENT),
        disc(item.end, 5, ACCENT)
      ].join("");
    }
    if (item.type === "support") return capsule(item.a, item.b, 4, GEAR);
    if (item.type === "pad") return rect(item.x, item.y, item.w, item.h || 8, GEAR, 2);
    return "";
  }).join("");
}

function drawSideFigure(pose) {
  const near = pose.accent === "far" ? MUTED : (pose.accent === "near" || pose.accent === "arms" || pose.accent === "legs" ? ACCENT : INK);
  const far = pose.accent === "far" ? ACCENT : MUTED;
  const torso = pose.accent === "torso" ? ACCENT : INK;
  const parts = [];
  if (pose.farArm) {
    parts.push(capsule(pose.farShoulder || pose.shoulder, pose.farElbow, 7, far));
    parts.push(capsule(pose.farElbow, pose.farHand, 6, far));
  }
  if (pose.farLeg) {
    parts.push(capsule(pose.farHip || pose.hip, pose.farKnee, 8, far));
    parts.push(capsule(pose.farKnee, pose.farFoot, 7, far));
  }
  parts.push(capsule(pose.hip, pose.neck, 13, torso));
  parts.push(disc(pose.head, 8.5, INK));
  if (pose.nearLeg !== false) {
    parts.push(capsule(pose.hip, pose.knee, 9, pose.accent === "legs" ? ACCENT : INK));
    parts.push(capsule(pose.knee, pose.foot, 8, pose.accent === "legs" ? ACCENT : INK));
    const toe = pose.toe || [pose.foot[0] + (pose.facing || 1) * 8, pose.foot[1] + 1];
    parts.push(capsule(pose.foot, toe, 5, pose.accent === "legs" ? ACCENT : INK));
  }
  if (pose.nearArm !== false) {
    const arm = pose.accent === "near" || pose.accent === "arms" ? ACCENT : INK;
    parts.push(capsule(pose.shoulder, pose.elbow, 8, arm));
    parts.push(capsule(pose.elbow, pose.hand, 7, arm));
  }
  if (pose.dumbbell) parts.push(dumbbell(pose.hand, pose.dumbbellAngle || 0));
  if (pose.dumbbellFar && pose.farHand) parts.push(dumbbell(pose.farHand, pose.dumbbellAngle || 0));
  if (pose.barbell) parts.push(barbell(pose.barbellAt || pose.hand, pose.barbellAngle || 0, pose.barbellLength || 26));
  (pose.marks || []).forEach((mark) => {
    if (mark.type === "circle") parts.push(disc(mark.at, mark.r, mark.fill || ACCENT));
  });
  return parts.join("");
}

function drawFrontFigure(pose) {
  const arm = pose.accent === "arms" ? ACCENT : INK;
  const legs = pose.accent === "legs" ? ACCENT : INK;
  const torso = pose.accent === "torso" ? ACCENT : INK;
  const parts = [
    capsule(pose.hip, pose.neck, 14, torso),
    disc(pose.head, 8.5, INK),
    capsule(pose.leftHip || [pose.hip[0] - 6, pose.hip[1]], pose.leftKnee, 8.5, legs),
    capsule(pose.leftKnee, pose.leftFoot, 7.5, legs),
    capsule(pose.rightHip || [pose.hip[0] + 6, pose.hip[1]], pose.rightKnee, 8.5, legs),
    capsule(pose.rightKnee, pose.rightFoot, 7.5, legs),
    capsule(pose.leftShoulder, pose.leftElbow, 7.5, arm),
    capsule(pose.leftElbow, pose.leftHand, 6.5, arm),
    capsule(pose.rightShoulder, pose.rightElbow, 7.5, arm),
    capsule(pose.rightElbow, pose.rightHand, 6.5, arm)
  ];
  if (pose.dumbbellLeft) parts.push(dumbbell(pose.leftHand, 90));
  if (pose.dumbbellRight) parts.push(dumbbell(pose.rightHand, 90));
  if (pose.barbell) parts.push(barbell([(pose.leftHand[0] + pose.rightHand[0]) / 2, (pose.leftHand[1] + pose.rightHand[1]) / 2], 0, 30));
  return parts.join("");
}

function frameSvg(pose, label) {
  const figure = pose.view === "front" ? drawFrontFigure(pose) : drawSideFigure(pose);
  return `
    <g>
      <rect x="0" y="0" width="140" height="168" rx="4" fill="${FRAME_BG}"/>
      ${drawGear(pose.gear || [{ type: "floor", y: 148 }])}
      ${figure}
      <text x="70" y="162" text-anchor="middle" fill="${MUTED}" font-size="11" font-family="Archivo, sans-serif" font-weight="700">${label}</text>
    </g>
  `;
}

function renderGuideSvg(guide) {
  return `<svg class="movement-guide-svg" viewBox="0 0 300 168" role="img" aria-label="${escapeXml(guide.title)} start and peak positions">
    <g transform="translate(4 0)">${frameSvg(guide.start, "Start")}</g>
    <path d="M148 78 l10 8 -10 8" fill="none" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(156 0)">${frameSvg(guide.peak, guide.peakLabel || "Peak")}</g>
  </svg>`;
}

function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function side(overrides) {
  return {
    view: "side",
    facing: 1,
    gear: [{ type: "floor", y: 148 }],
    ...overrides
  };
}

function front(overrides) {
  return {
    view: "front",
    gear: [{ type: "floor", y: 148 }],
    ...overrides
  };
}

const GUIDES = [
  {
    id: "trap-3-raise",
    title: "Trap-3 raise",
    names: ["Trap-3 raise", "Trap 3 raise", "Lower-trap raise", "One-arm Y raise"],
    cues: [
      { label: "Setup", text: "Hinge over bench, arm hangs" },
      { label: "Motion", text: "Raise in a Y, thumb up" },
      { label: "Cue", text: "Light load, no twist" }
    ],
    start: side({
      accent: "near",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 78, w: 78, h: 8, leg: 62 }],
      head: [42, 70], neck: [54, 76], shoulder: [58, 80], hip: [104, 86],
      elbow: [58, 108], hand: [58, 132],
      knee: [116, 118], foot: [122, 146],
      farArm: true, farShoulder: [62, 78], farElbow: [48, 78], farHand: [36, 78],
      dumbbell: true
    }),
    peak: side({
      accent: "near",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 78, w: 78, h: 8, leg: 62 }],
      head: [42, 70], neck: [54, 76], shoulder: [58, 80], hip: [104, 86],
      elbow: [40, 58], hand: [22, 40],
      knee: [116, 118], foot: [122, 146],
      farArm: true, farShoulder: [62, 78], farElbow: [48, 78], farHand: [36, 78],
      dumbbell: true, dumbbellAngle: -40
    })
  },
  {
    id: "barbell-back-squat",
    title: "Barbell back squat",
    names: ["Barbell back squat", "Back squat", "Barbell squat"],
    cues: [
      { label: "Setup", text: "Bar on upper back, feet set" },
      { label: "Motion", text: "Sit down, then stand" },
      { label: "Cue", text: "Chest up, knees track" }
    ],
    start: side({
      gear: [{ type: "floor", y: 148 }, { type: "rack", x: 28, y: 58 }],
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [58, 62], hand: [62, 54],
      knee: [72, 120], foot: [74, 146],
      barbell: true, barbellAt: [70, 52], barbellLength: 22
    }),
    peak: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "rack", x: 28, y: 58 }],
      head: [78, 62], neck: [74, 74], shoulder: [72, 80], hip: [62, 112],
      elbow: [60, 84], hand: [64, 76],
      knee: [92, 124], foot: [78, 146],
      barbell: true, barbellAt: [72, 76], barbellLength: 22
    })
  },
  {
    id: "bodyweight-squat",
    title: "Bodyweight squat",
    names: ["Bodyweight squat", "Air squat", "Warm-up bodyweight squat", "Easy bodyweight squats"],
    cues: [
      { label: "Setup", text: "Feet planted, stand tall" },
      { label: "Motion", text: "Sit back, then stand" },
      { label: "Cue", text: "Knees follow the toes" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [78, 78], hand: [86, 96],
      knee: [72, 120], foot: [74, 146]
    }),
    peak: side({
      accent: "legs",
      head: [80, 62], neck: [76, 74], shoulder: [74, 80], hip: [62, 112],
      elbow: [92, 86], hand: [108, 88],
      knee: [92, 124], foot: [78, 146]
    })
  },
  {
    id: "goblet-squat",
    title: "Goblet squat",
    names: ["Goblet squat", "Dumbbell goblet squat", "Kettlebell goblet squat"],
    cues: [
      { label: "Setup", text: "Weight close at the chest" },
      { label: "Motion", text: "Sit down, drive up" },
      { label: "Cue", text: "Whole foot stays planted" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [82, 72], hand: [78, 64],
      knee: [72, 120], foot: [74, 146],
      dumbbell: true, dumbbellAngle: 90
    }),
    peak: side({
      accent: "legs",
      head: [80, 62], neck: [76, 74], shoulder: [74, 80], hip: [62, 112],
      elbow: [88, 90], hand: [82, 82],
      knee: [92, 124], foot: [78, 146],
      dumbbell: true, dumbbellAngle: 90
    })
  },
  {
    id: "barbell-bench-press",
    title: "Barbell bench press",
    names: ["Barbell bench press", "Barbell chest press", "Chest press with barbell", "Bench press", "Horizontal press"],
    cues: [
      { label: "Setup", text: "Feet planted, blades set" },
      { label: "Motion", text: "Lower to chest, press up" },
      { label: "Cue", text: "Wrists stacked, no bounce" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 22, y: 96, w: 96, h: 8, leg: 44 }],
      head: [36, 88], neck: [50, 92], shoulder: [58, 94], hip: [96, 96],
      elbow: [58, 70], hand: [58, 48],
      knee: [112, 118], foot: [118, 146],
      barbell: true, barbellAt: [58, 46], barbellLength: 24
    }),
    peak: side({
      accent: "arms",
      peakLabel: "Peak",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 22, y: 96, w: 96, h: 8, leg: 44 }],
      head: [36, 88], neck: [50, 92], shoulder: [58, 94], hip: [96, 96],
      elbow: [70, 78], hand: [62, 78],
      knee: [112, 118], foot: [118, 146],
      barbell: true, barbellAt: [62, 76], barbellLength: 24
    }),
    peakLabel: "Bottom"
  },
  {
    id: "incline-dumbbell-press",
    title: "Incline dumbbell press",
    names: ["Incline dumbbell press", "Incline dumbbell chest press", "Incline DB press", "Incline press", "Two-arm incline dumbbell chest press"],
    cues: [
      { label: "Setup", text: "Modest incline, feet planted" },
      { label: "Motion", text: "Press up, lower with control" },
      { label: "Cue", text: "Elbows slightly tucked" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "incline", x: 28, y: 62 }],
      head: [48, 58], neck: [58, 68], shoulder: [64, 74], hip: [96, 96],
      elbow: [78, 62], hand: [70, 46],
      knee: [112, 118], foot: [118, 146],
      dumbbell: true, dumbbellFar: true,
      farArm: true, farShoulder: [66, 76], farElbow: [80, 64], farHand: [72, 48]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "incline", x: 28, y: 62 }],
      head: [48, 58], neck: [58, 68], shoulder: [64, 74], hip: [96, 96],
      elbow: [78, 78], hand: [70, 70],
      knee: [112, 118], foot: [118, 146],
      dumbbell: true
    }),
    peakLabel: "Bottom"
  },
  {
    id: "push-up",
    title: "Push-up",
    names: ["Push-up", "Push-ups", "Warm-up push-ups", "Wall push-up"],
    cues: [
      { label: "Setup", text: "Straight line, hands set" },
      { label: "Motion", text: "Lower chest, press away" },
      { label: "Cue", text: "Hips stay in line" }
    ],
    start: side({
      accent: "arms",
      head: [28, 86], neck: [42, 90], shoulder: [50, 92], hip: [88, 96],
      elbow: [50, 118], hand: [50, 146],
      knee: [112, 112], foot: [128, 146]
    }),
    peak: side({
      accent: "arms",
      head: [28, 112], neck: [42, 116], shoulder: [50, 118], hip: [88, 120],
      elbow: [38, 132], hand: [50, 146],
      knee: [112, 128], foot: [128, 146]
    }),
    peakLabel: "Bottom"
  },
  {
    id: "incline-push-up",
    title: "Incline push-up",
    names: ["Incline push-up", "Incline push-ups"],
    cues: [
      { label: "Setup", text: "Hands on bench, body long" },
      { label: "Motion", text: "Lower chest, press away" },
      { label: "Cue", text: "Hips stay in line" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 92, w: 52, h: 8, leg: 48 }],
      head: [36, 70], neck: [50, 76], shoulder: [58, 80], hip: [96, 96],
      elbow: [50, 86], hand: [42, 92],
      knee: [116, 116], foot: [128, 146]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 92, w: 52, h: 8, leg: 48 }],
      head: [36, 86], neck: [50, 90], shoulder: [58, 92], hip: [96, 104],
      elbow: [42, 96], hand: [42, 92],
      knee: [116, 120], foot: [128, 146]
    }),
    peakLabel: "Bottom"
  },
  {
    id: "pull-ups",
    title: "Pull-ups",
    names: ["Pull-ups", "Pull-up", "Bodyweight pull-up", "Assisted pull-up", "Vertical pull", "Chin-up", "Chin-ups"],
    cues: [
      { label: "Setup", text: "Hang tall, brace" },
      { label: "Motion", text: "Pull chin toward the bar" },
      { label: "Cue", text: "No swing, lower slowly" }
    ],
    start: front({
      accent: "arms",
      gear: [{ type: "bar", x1: 28, x2: 112, y: 28 }],
      head: [70, 52], neck: [70, 64], hip: [70, 104],
      leftShoulder: [56, 68], leftElbow: [46, 48], leftHand: [42, 28],
      rightShoulder: [84, 68], rightElbow: [94, 48], rightHand: [98, 28],
      leftKnee: [62, 128], leftFoot: [60, 146],
      rightKnee: [78, 128], rightFoot: [80, 146]
    }),
    peak: front({
      accent: "arms",
      gear: [{ type: "bar", x1: 28, x2: 112, y: 28 }],
      head: [70, 36], neck: [70, 48], hip: [70, 88],
      leftShoulder: [56, 52], leftElbow: [42, 40], leftHand: [42, 28],
      rightShoulder: [84, 52], rightElbow: [98, 40], rightHand: [98, 28],
      leftKnee: [62, 114], leftFoot: [60, 136],
      rightKnee: [78, 114], rightFoot: [80, 136]
    })
  },
  {
    id: "bird-dog",
    title: "Bird-dog",
    names: ["Bird-dog", "Bird dog", "Quadruped bird-dog", "Bird-dog exercise"],
    cues: [
      { label: "Setup", text: "Hands and knees, spine quiet" },
      { label: "Motion", text: "Reach opposite arm and leg" },
      { label: "Cue", text: "Hips stay square" }
    ],
    start: side({
      head: [34, 78], neck: [48, 82], shoulder: [54, 86], hip: [96, 88],
      elbow: [50, 116], hand: [48, 146],
      knee: [100, 118], foot: [104, 146],
      farArm: true, farShoulder: [56, 88], farElbow: [58, 116], farHand: [60, 146],
      farLeg: true, farHip: [94, 90], farKnee: [92, 118], farFoot: [90, 146]
    }),
    peak: side({
      accent: "near",
      head: [34, 78], neck: [48, 82], shoulder: [54, 86], hip: [96, 88],
      elbow: [36, 78], hand: [16, 74],
      knee: [100, 118], foot: [104, 146],
      farArm: true, farShoulder: [56, 88], farElbow: [58, 116], farHand: [60, 146],
      farLeg: true, farHip: [94, 90], farKnee: [118, 86], farFoot: [136, 82]
    })
  },
  {
    id: "dead-bug",
    title: "Dead bug",
    names: ["Dead bug", "Dead bugs", "Deadbug"],
    cues: [
      { label: "Setup", text: "On back, arms and knees up" },
      { label: "Motion", text: "Reach opposite arm and leg" },
      { label: "Cue", text: "Low back stays quiet" }
    ],
    start: side({
      accent: "torso",
      head: [28, 118], neck: [42, 122], shoulder: [50, 122], hip: [92, 124],
      elbow: [50, 96], hand: [50, 74],
      knee: [92, 96], foot: [112, 96]
    }),
    peak: side({
      accent: "near",
      head: [28, 118], neck: [42, 122], shoulder: [50, 122], hip: [92, 124],
      elbow: [32, 112], hand: [14, 108],
      knee: [92, 96], foot: [112, 96],
      farLeg: true, farHip: [92, 126], farKnee: [114, 128], farFoot: [134, 132]
    })
  },
  {
    id: "back-extension",
    title: "Back extension",
    names: ["Back extension", "Back extensions", "Bodyweight back extension", "Back extension progression", "Back extension bench"],
    cues: [
      { label: "Setup", text: "Hips on pad, feet locked" },
      { label: "Motion", text: "Hinge down, rise to a line" },
      { label: "Cue", text: "Stop at a straight body" }
    ],
    start: side({
      gear: [{ type: "floor", y: 148 }, { type: "pad", x: 58, y: 92, w: 36, h: 10 }, { type: "box", x: 86, y: 118, w: 28, h: 30 }],
      head: [78, 48], neck: [76, 62], shoulder: [76, 68], hip: [74, 96],
      elbow: [64, 78], hand: [70, 70],
      knee: [92, 118], foot: [108, 140]
    }),
    peak: side({
      accent: "torso",
      gear: [{ type: "floor", y: 148 }, { type: "pad", x: 58, y: 92, w: 36, h: 10 }, { type: "box", x: 86, y: 118, w: 28, h: 30 }],
      head: [40, 108], neck: [52, 104], shoulder: [58, 102], hip: [74, 96],
      elbow: [50, 112], hand: [42, 108],
      knee: [92, 118], foot: [108, 140]
    }),
    peakLabel: "Lower"
  },
  {
    id: "romanian-deadlift",
    title: "Romanian deadlift",
    names: ["Romanian deadlift", "RDL", "Hip hinge", "Hip hinge pattern", "Kettlebell deadlift", "Cable pull-through"],
    cues: [
      { label: "Setup", text: "Soft knees, weight close" },
      { label: "Motion", text: "Hinge hips back, then stand" },
      { label: "Cue", text: "Spine stays long" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [74, 82], hand: [76, 108],
      knee: [72, 120], foot: [74, 146],
      barbell: true, barbellAt: [78, 110], barbellLength: 18
    }),
    peak: side({
      accent: "torso",
      head: [108, 78], neck: [96, 82], shoulder: [90, 84], hip: [62, 96],
      elbow: [92, 108], hand: [94, 128],
      knee: [70, 122], foot: [74, 146],
      barbell: true, barbellAt: [96, 130], barbellLength: 18
    })
  },
  {
    id: "seated-good-morning",
    title: "Seated good morning",
    names: ["Seated good morning", "Seated hip hinge", "Dumbbell seated good morning"],
    cues: [
      { label: "Setup", text: "Sit tall, feet planted" },
      { label: "Motion", text: "Hinge forward from the hips" },
      { label: "Cue", text: "Spine stays long" }
    ],
    start: side({
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 36, y: 108, w: 58, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [62, 68], hip: [62, 106],
      elbow: [70, 86], hand: [74, 100],
      knee: [86, 118], foot: [90, 146]
    }),
    peak: side({
      accent: "torso",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 36, y: 108, w: 58, h: 8, leg: 32 }],
      head: [96, 78], neck: [84, 82], shoulder: [78, 86], hip: [62, 106],
      elbow: [86, 100], hand: [92, 112],
      knee: [86, 118], foot: [90, 146]
    })
  },
  {
    id: "seated-biceps-curl",
    title: "Seated biceps curl",
    names: ["Seated biceps curl", "Seated dumbbell biceps curl", "Seated curl", "Dumbbell seated biceps curl", "Biceps curl", "Dumbbell curl", "Curl", "Barbell curl", "EZ-bar curl", "Incline dumbbell curl"],
    cues: [
      { label: "Setup", text: "Sit tall, elbows close" },
      { label: "Motion", text: "Curl up, lower slowly" },
      { label: "Cue", text: "No swing or arch" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [66, 96], hand: [68, 122],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [66, 96], hand: [78, 72],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true, dumbbellAngle: 70
    })
  },
  {
    id: "hammer-curl",
    title: "Hammer curl",
    names: ["Hammer curl", "Seated hammer curl", "Dumbbell hammer curl", "Neutral-grip curl"],
    cues: [
      { label: "Setup", text: "Palms in, elbows quiet" },
      { label: "Motion", text: "Curl without turning the wrist" },
      { label: "Cue", text: "Torso stays still" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [66, 96], hand: [68, 122],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true, dumbbellAngle: 90
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [66, 96], hand: [78, 72],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true, dumbbellAngle: 90
    })
  },
  {
    id: "triceps-pressdown",
    title: "Triceps pressdown",
    names: ["Triceps pressdown", "Cable triceps pressdown", "Rope triceps pressdown", "Triceps pushdown"],
    cues: [
      { label: "Setup", text: "Elbows pinned, stand tall" },
      { label: "Motion", text: "Press down, return slowly" },
      { label: "Cue", text: "Move at the elbows" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "cable", x: 112, y: 28, to: [86, 78] }],
      head: [62, 36], neck: [62, 50], shoulder: [62, 56], hip: [62, 92],
      elbow: [70, 78], hand: [86, 78],
      knee: [64, 120], foot: [66, 146]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "cable", x: 112, y: 28, to: [78, 112] }],
      head: [62, 36], neck: [62, 50], shoulder: [62, 56], hip: [62, 92],
      elbow: [70, 78], hand: [78, 112],
      knee: [64, 120], foot: [66, 146]
    })
  },
  {
    id: "overhead-triceps-extension",
    title: "Overhead triceps extension",
    names: ["Overhead triceps extension", "Overhead dumbbell triceps extension", "Triceps extension"],
    cues: [
      { label: "Setup", text: "Weight overhead, ribs down" },
      { label: "Motion", text: "Bend elbows, then straighten" },
      { label: "Cue", text: "Upper arms stay still" }
    ],
    start: side({
      accent: "arms",
      head: [66, 40], neck: [66, 54], shoulder: [66, 60], hip: [66, 96],
      elbow: [66, 36], hand: [66, 18],
      knee: [68, 122], foot: [70, 146],
      dumbbell: true, dumbbellAngle: 90
    }),
    peak: side({
      accent: "arms",
      head: [66, 40], neck: [66, 54], shoulder: [66, 60], hip: [66, 96],
      elbow: [78, 42], hand: [62, 28],
      knee: [68, 122], foot: [70, 146],
      dumbbell: true
    }),
    peakLabel: "Bottom"
  },
  {
    id: "bench-dips",
    title: "Bench dips",
    names: ["Bench dips", "Bench dip", "Seated bench dips"],
    cues: [
      { label: "Setup", text: "Hands on bench, hips close" },
      { label: "Motion", text: "Lower, then press up" },
      { label: "Cue", text: "Elbows point back" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 96, w: 52, h: 8, leg: 44 }],
      head: [78, 52], neck: [76, 66], shoulder: [74, 72], hip: [78, 104],
      elbow: [62, 86], hand: [52, 96],
      knee: [104, 122], foot: [122, 146]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 18, y: 96, w: 52, h: 8, leg: 44 }],
      head: [78, 72], neck: [76, 86], shoulder: [74, 92], hip: [80, 118],
      elbow: [58, 100], hand: [52, 96],
      knee: [106, 128], foot: [122, 146]
    }),
    peakLabel: "Bottom"
  },
  {
    id: "t-bar-row",
    title: "T-bar row",
    names: ["T-bar row", "T-bar rows", "Landmine T-bar row", "Landmine row", "Barbell T-bar row", "V-handle T-bar row", "T-bar row (rack landmine)"],
    cues: [
      { label: "Setup", text: "Hinge, spine neutral" },
      { label: "Motion", text: "Row elbows back" },
      { label: "Cue", text: "Torso angle stays fixed" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "landmine", anchor: [28, 146], end: [78, 128] }],
      head: [96, 62], neck: [86, 70], shoulder: [80, 76], hip: [62, 96],
      elbow: [80, 104], hand: [80, 128],
      knee: [70, 122], foot: [74, 146]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "landmine", anchor: [28, 146], end: [70, 96] }],
      head: [96, 62], neck: [86, 70], shoulder: [80, 76], hip: [62, 96],
      elbow: [62, 86], hand: [70, 96],
      knee: [70, 122], foot: [74, 146]
    })
  },
  {
    id: "cable-row",
    title: "Cable row",
    names: ["Seated low-pulley cable row", "Cable row", "Seated cable row", "Low-pulley row", "Chest-supported row", "Chest-supported dumbbell row", "Dumbbell row"],
    cues: [
      { label: "Setup", text: "Tall chest, arms long" },
      { label: "Motion", text: "Pull elbows back" },
      { label: "Cue", text: "No rocking" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 28, y: 112, w: 50, h: 8, leg: 28 }, { type: "cable", x: 118, y: 96, to: [86, 96] }],
      head: [52, 56], neck: [52, 70], shoulder: [54, 76], hip: [52, 110],
      elbow: [72, 86], hand: [86, 96],
      knee: [78, 122], foot: [96, 146]
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 28, y: 112, w: 50, h: 8, leg: 28 }, { type: "cable", x: 118, y: 96, to: [62, 88] }],
      head: [52, 56], neck: [52, 70], shoulder: [54, 76], hip: [52, 110],
      elbow: [42, 86], hand: [62, 88],
      knee: [78, 122], foot: [96, 146]
    })
  },
  {
    id: "step-up",
    title: "Step-up",
    names: ["Step-up", "Step-ups", "Bodyweight step-ups", "Weighted step-up", "Weighted step-ups", "Dumbbell step-ups", "Vest step-ups"],
    cues: [
      { label: "Setup", text: "Whole foot on the box" },
      { label: "Motion", text: "Stand up, step down slow" },
      { label: "Cue", text: "Knee tracks the toe" }
    ],
    start: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "box", x: 78, y: 112, w: 46, h: 36 }],
      head: [58, 40], neck: [58, 54], shoulder: [58, 60], hip: [58, 96],
      elbow: [66, 82], hand: [70, 100],
      knee: [78, 112], foot: [92, 112],
      farLeg: true, farHip: [56, 98], farKnee: [52, 124], farFoot: [50, 146]
    }),
    peak: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "box", x: 78, y: 112, w: 46, h: 36 }],
      head: [96, 28], neck: [96, 42], shoulder: [96, 48], hip: [96, 84],
      elbow: [104, 70], hand: [108, 88],
      knee: [98, 100], foot: [100, 112]
    })
  },
  {
    id: "split-squat",
    title: "Supported ATG split squat",
    names: ["Supported ATG split squat", "ATG split squat", "Assisted ATG split squat", "Front-foot-elevated ATG split squat", "Supported split squat", "Split squat", "Split squat stretch", "Rear-foot elevated split squat"],
    cues: [
      { label: "Setup", text: "Split stance, hold support" },
      { label: "Motion", text: "Lower, then drive up" },
      { label: "Cue", text: "Front heel stays down" }
    ],
    start: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "support", a: [28, 70], b: [28, 146] }],
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [50, 70], hand: [28, 78],
      knee: [86, 118], foot: [96, 146],
      farLeg: true, farHip: [68, 94], farKnee: [52, 124], farFoot: [42, 146]
    }),
    peak: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "support", a: [28, 70], b: [28, 146] }],
      head: [74, 58], neck: [72, 72], shoulder: [72, 78], hip: [68, 112],
      elbow: [50, 86], hand: [28, 90],
      knee: [96, 124], foot: [98, 146],
      farLeg: true, farHip: [66, 114], farKnee: [48, 136], farFoot: [40, 146]
    })
  },
  {
    id: "tibialis-raise",
    title: "Tibialis raise",
    names: ["Tibialis raise", "Wall tibialis raise", "Tib raise", "Tibialis raises"],
    cues: [
      { label: "Setup", text: "Back on wall, heels down" },
      { label: "Motion", text: "Lift toes toward shins" },
      { label: "Cue", text: "Move only at the ankles" }
    ],
    start: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "wall", x: 28 }],
      head: [52, 40], neck: [50, 54], shoulder: [50, 60], hip: [48, 96],
      elbow: [58, 82], hand: [62, 100],
      knee: [62, 122], foot: [78, 146],
      toe: [90, 146]
    }),
    peak: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "wall", x: 28 }],
      head: [58, 40], neck: [56, 54], shoulder: [56, 60], hip: [54, 96],
      elbow: [64, 82], hand: [68, 100],
      knee: [70, 122], foot: [84, 146],
      toe: [96, 124]
    })
  },
  {
    id: "calf-raise",
    title: "Calf raise",
    names: ["Calf raise", "Single-leg calf raise", "Seated calf raise"],
    cues: [
      { label: "Setup", text: "Stand tall, feet set" },
      { label: "Motion", text: "Rise onto the toes" },
      { label: "Cue", text: "Lower with control" }
    ],
    start: side({
      accent: "legs",
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [78, 78], hand: [82, 98],
      knee: [72, 120], foot: [74, 146]
    }),
    peak: side({
      accent: "legs",
      head: [70, 28], neck: [70, 42], shoulder: [70, 48], hip: [70, 84],
      elbow: [78, 70], hand: [82, 90],
      knee: [72, 114], foot: [74, 134],
      toe: [86, 146]
    })
  },
  {
    id: "backward-walking",
    title: "Backward walking",
    names: ["Backward walking", "Easy backward walking", "Warm-up backward walking", "Retro walking", "Backward walk", "Backward walk or sled", "Treadmill backward walk"],
    cues: [
      { label: "Setup", text: "Clear path, stand tall" },
      { label: "Motion", text: "Short steps backward" },
      { label: "Cue", text: "Land softly" }
    ],
    start: side({
      facing: -1,
      head: [78, 36], neck: [76, 50], shoulder: [76, 56], hip: [74, 92],
      elbow: [68, 78], hand: [62, 96],
      knee: [86, 118], foot: [96, 146],
      farLeg: true, farHip: [72, 94], farKnee: [60, 120], farFoot: [50, 146]
    }),
    peak: side({
      facing: -1,
      head: [70, 36], neck: [68, 50], shoulder: [68, 56], hip: [66, 92],
      elbow: [76, 78], hand: [84, 94],
      knee: [54, 118], foot: [42, 146],
      farLeg: true, farHip: [68, 94], farKnee: [80, 120], farFoot: [90, 146]
    }),
    peakLabel: "Step"
  },
  {
    id: "shoulder-circles",
    title: "Shoulder circles",
    names: ["Shoulder circles", "Gentle shoulder circles", "Warm-up shoulder circles", "Shoulder rolls"],
    cues: [
      { label: "Setup", text: "Stand tall, arms relaxed" },
      { label: "Motion", text: "Roll shoulders slowly" },
      { label: "Cue", text: "Keep the neck easy" }
    ],
    start: front({
      accent: "arms",
      head: [70, 36], neck: [70, 50], hip: [70, 96],
      leftShoulder: [54, 56], leftElbow: [48, 82], leftHand: [46, 108],
      rightShoulder: [86, 56], rightElbow: [92, 82], rightHand: [94, 108],
      leftKnee: [62, 122], leftFoot: [60, 146],
      rightKnee: [78, 122], rightFoot: [80, 146]
    }),
    peak: front({
      accent: "arms",
      head: [70, 36], neck: [70, 50], hip: [70, 96],
      leftShoulder: [54, 50], leftElbow: [46, 70], leftHand: [48, 92],
      rightShoulder: [86, 50], rightElbow: [94, 70], rightHand: [92, 92],
      leftKnee: [62, 122], leftFoot: [60, 146],
      rightKnee: [78, 122], rightFoot: [80, 146]
    }),
    peakLabel: "Roll"
  },
  {
    id: "march-on-the-spot",
    title: "March on the spot",
    names: ["March on the spot", "Marching on the spot", "Warm-up march", "Easy march in place", "March in place"],
    cues: [
      { label: "Setup", text: "Stand tall, look ahead" },
      { label: "Motion", text: "Alternate easy knee lifts" },
      { label: "Cue", text: "Stay relaxed" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [62, 78], hand: [58, 96],
      knee: [72, 120], foot: [74, 146]
    }),
    peak: side({
      accent: "legs",
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [80, 74], hand: [88, 88],
      knee: [86, 100], foot: [78, 118],
      farLeg: true, farHip: [68, 94], farKnee: [66, 122], farFoot: [64, 146]
    }),
    peakLabel: "March"
  },
  {
    id: "cable-crunch",
    title: "Cable crunch",
    names: ["Standing cable crunch", "Cable crunch", "Standing crunch", "Weighted cable crunch", "Standing weighted cable crunch", "Cable crunch (kneeling)", "Kneeling cable crunch"],
    cues: [
      { label: "Setup", text: "Rope by the ears, hips quiet" },
      { label: "Motion", text: "Curl ribs toward pelvis" },
      { label: "Cue", text: "Do not hinge at the hips" }
    ],
    start: side({
      accent: "torso",
      gear: [{ type: "floor", y: 148 }, { type: "cable", x: 28, y: 24, to: [62, 48] }],
      head: [70, 40], neck: [68, 54], shoulder: [68, 60], hip: [66, 96],
      elbow: [62, 52], hand: [62, 48],
      knee: [68, 122], foot: [70, 146]
    }),
    peak: side({
      accent: "torso",
      gear: [{ type: "floor", y: 148 }, { type: "cable", x: 28, y: 24, to: [78, 78] }],
      head: [86, 62], neck: [78, 72], shoulder: [74, 78], hip: [66, 100],
      elbow: [80, 70], hand: [78, 78],
      knee: [70, 124], foot: [70, 146]
    })
  },
  {
    id: "childs-pose",
    title: "Child's pose",
    names: ["Child's pose", "Childs pose", "Child's pose stretch", "Resting child's pose"],
    cues: [
      { label: "Setup", text: "Kneel, sit toward heels" },
      { label: "Motion", text: "Reach arms forward" },
      { label: "Cue", text: "Breathe, do not force" }
    ],
    start: side({
      head: [70, 48], neck: [70, 62], shoulder: [70, 68], hip: [70, 104],
      elbow: [78, 90], hand: [82, 112],
      knee: [58, 132], foot: [42, 146]
    }),
    peak: side({
      accent: "torso",
      head: [36, 118], neck: [50, 116], shoulder: [58, 114], hip: [92, 118],
      elbow: [40, 128], hand: [22, 140],
      knee: [100, 136], foot: [118, 146]
    }),
    peakLabel: "Rest"
  },
  {
    id: "hip-flexor-stretch",
    title: "Half-kneeling hip-flexor stretch",
    names: ["Half-kneeling hip-flexor stretch", "Kneeling hip-flexor stretch", "Hip flexor stretch", "Couch stretch", "Active couch stretch"],
    cues: [
      { label: "Setup", text: "Half kneel, torso tall" },
      { label: "Motion", text: "Tuck pelvis, shift gently" },
      { label: "Cue", text: "Do not arch the back" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [68, 96],
      elbow: [78, 78], hand: [82, 96],
      knee: [92, 118], foot: [108, 146],
      farLeg: true, farHip: [66, 98], farKnee: [52, 146], farFoot: [36, 146]
    }),
    peak: side({
      accent: "legs",
      head: [86, 38], neck: [84, 52], shoulder: [84, 58], hip: [82, 98],
      elbow: [92, 80], hand: [96, 98],
      knee: [106, 118], foot: [118, 146],
      farLeg: true, farHip: [78, 100], farKnee: [52, 146], farFoot: [30, 146]
    }),
    peakLabel: "Stretch"
  },
  {
    id: "hamstring-stretch",
    title: "Supine hamstring stretch",
    names: ["Supine hamstring stretch", "Lying hamstring stretch", "Hamstring stretch on back", "Supine strap hamstring stretch"],
    cues: [
      { label: "Setup", text: "Lie on your back" },
      { label: "Motion", text: "Raise one leg gently" },
      { label: "Cue", text: "Keep the pelvis heavy" }
    ],
    start: side({
      head: [28, 118], neck: [42, 122], shoulder: [50, 122], hip: [88, 124],
      elbow: [58, 112], hand: [70, 108],
      knee: [112, 124], foot: [132, 126]
    }),
    peak: side({
      accent: "legs",
      head: [28, 118], neck: [42, 122], shoulder: [50, 122], hip: [88, 124],
      elbow: [78, 96], hand: [92, 78],
      knee: [96, 78], foot: [100, 48],
      farLeg: true, farHip: [88, 126], farKnee: [112, 128], farFoot: [132, 130]
    }),
    peakLabel: "Stretch"
  },
  {
    id: "elephant-walk",
    title: "Supported elephant walk",
    names: ["Supported elephant walk", "Elephant walk", "ATG elephant walk", "Supported elephant walks"],
    cues: [
      { label: "Setup", text: "Hands high on support" },
      { label: "Motion", text: "Straighten one knee gently" },
      { label: "Cue", text: "Keep the range easy" }
    ],
    start: side({
      gear: [{ type: "floor", y: 148 }, { type: "support", a: [28, 78], b: [52, 78] }],
      head: [70, 62], neck: [64, 74], shoulder: [60, 80], hip: [78, 104],
      elbow: [48, 78], hand: [36, 78],
      knee: [86, 124], foot: [90, 146],
      farLeg: true, farHip: [76, 106], farKnee: [68, 126], farFoot: [64, 146]
    }),
    peak: side({
      accent: "legs",
      gear: [{ type: "floor", y: 148 }, { type: "support", a: [28, 78], b: [52, 78] }],
      head: [70, 62], neck: [64, 74], shoulder: [60, 80], hip: [78, 104],
      elbow: [48, 78], hand: [36, 78],
      knee: [98, 124], foot: [112, 146],
      toe: [122, 146],
      farLeg: true, farHip: [76, 106], farKnee: [62, 128], farFoot: [54, 146]
    }),
    peakLabel: "Switch"
  },
  {
    id: "pigeon-stretch",
    title: "Supported pigeon stretch",
    names: ["Supported pigeon stretch", "Pigeon pose", "Pigeon stretch", "Supported pigeon pose"],
    cues: [
      { label: "Setup", text: "Front shin across, back leg long" },
      { label: "Motion", text: "Ease forward with support" },
      { label: "Cue", text: "Keep the stretch mild" }
    ],
    start: side({
      head: [48, 70], neck: [58, 80], shoulder: [64, 86], hip: [86, 108],
      elbow: [58, 112], hand: [50, 140],
      knee: [70, 132], foot: [52, 140],
      farLeg: true, farHip: [88, 110], farKnee: [112, 128], farFoot: [132, 146]
    }),
    peak: side({
      accent: "torso",
      head: [40, 96], neck: [52, 100], shoulder: [60, 104], hip: [86, 112],
      elbow: [50, 122], hand: [40, 140],
      knee: [70, 132], foot: [52, 140],
      farLeg: true, farHip: [88, 114], farKnee: [112, 130], farFoot: [132, 146]
    }),
    peakLabel: "Stretch"
  },
  {
    id: "side-plank",
    title: "Side plank",
    names: ["Side plank", "Side plank hold"],
    cues: [
      { label: "Setup", text: "Elbow under shoulder" },
      { label: "Motion", text: "Lift hips into a line" },
      { label: "Cue", text: "Do not sag or twist" }
    ],
    start: side({
      head: [36, 108], neck: [50, 112], shoulder: [56, 116], hip: [90, 128],
      elbow: [52, 136], hand: [40, 146],
      knee: [112, 132], foot: [130, 146]
    }),
    peak: side({
      accent: "torso",
      head: [36, 86], neck: [50, 90], shoulder: [56, 94], hip: [90, 100],
      elbow: [52, 120], hand: [40, 146],
      knee: [112, 118], foot: [130, 146]
    }),
    peakLabel: "Hold"
  },
  {
    id: "suitcase",
    title: "Suitcase hold",
    names: ["Suitcase hold", "Suitcase hold (anti-rotation)", "Suitcase carry", "Suitcase carry (anti-rotation)", "Farmer carry", "Farmer carries"],
    cues: [
      { label: "Setup", text: "Weight at one side, stand tall" },
      { label: "Motion", text: "Hold or walk without leaning" },
      { label: "Cue", text: "Ribs stay stacked" }
    ],
    start: side({
      accent: "near",
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [74, 82], hand: [76, 112],
      knee: [72, 120], foot: [74, 146],
      dumbbell: true, dumbbellAngle: 90
    }),
    peak: side({
      accent: "near",
      head: [78, 36], neck: [78, 50], shoulder: [78, 56], hip: [76, 92],
      elbow: [82, 82], hand: [84, 112],
      knee: [88, 118], foot: [98, 146],
      farLeg: true, farHip: [74, 94], farKnee: [64, 120], farFoot: [54, 146],
      dumbbell: true, dumbbellAngle: 90
    }),
    peakLabel: "Carry"
  },
  {
    id: "plank-shoulder-taps",
    title: "Plank shoulder taps",
    names: ["Plank shoulder taps", "Shoulder taps", "Plank"],
    cues: [
      { label: "Setup", text: "High plank, feet set" },
      { label: "Motion", text: "Tap opposite shoulder" },
      { label: "Cue", text: "Hips stay quiet" }
    ],
    start: side({
      head: [28, 86], neck: [42, 90], shoulder: [50, 92], hip: [88, 96],
      elbow: [50, 118], hand: [50, 146],
      knee: [112, 112], foot: [128, 146]
    }),
    peak: side({
      accent: "near",
      head: [28, 86], neck: [42, 90], shoulder: [50, 92], hip: [88, 96],
      elbow: [62, 84], hand: [74, 88],
      knee: [112, 112], foot: [128, 146],
      farArm: true, farShoulder: [52, 94], farElbow: [52, 120], farHand: [52, 146]
    }),
    peakLabel: "Tap"
  },
  {
    id: "mcgill-curl-up",
    title: "McGill curl-up",
    names: ["McGill curl-up", "McGill curl up", "Curl-up"],
    cues: [
      { label: "Setup", text: "One knee bent, hands under back" },
      { label: "Motion", text: "Lift head and shoulders a little" },
      { label: "Cue", text: "Keep the neck long" }
    ],
    start: side({
      head: [28, 118], neck: [42, 122], shoulder: [50, 122], hip: [90, 124],
      elbow: [58, 128], hand: [70, 130],
      knee: [108, 104], foot: [118, 146],
      farLeg: true, farHip: [90, 126], farKnee: [114, 128], farFoot: [134, 130]
    }),
    peak: side({
      accent: "torso",
      head: [32, 104], neck: [46, 110], shoulder: [54, 114], hip: [90, 124],
      elbow: [60, 126], hand: [72, 130],
      knee: [108, 104], foot: [118, 146],
      farLeg: true, farHip: [90, 126], farKnee: [114, 128], farFoot: [134, 130]
    })
  },
  {
    id: "lateral-raise",
    title: "Lateral raise",
    names: ["Lateral raise", "Lateral raises", "Dumbbell lateral raise", "Side raise"],
    cues: [
      { label: "Setup", text: "Stand tall, light bells" },
      { label: "Motion", text: "Raise arms out to shoulder height" },
      { label: "Cue", text: "No swing" }
    ],
    start: front({
      accent: "arms",
      head: [70, 36], neck: [70, 50], hip: [70, 96],
      leftShoulder: [54, 56], leftElbow: [48, 82], leftHand: [46, 108],
      rightShoulder: [86, 56], rightElbow: [92, 82], rightHand: [94, 108],
      leftKnee: [62, 122], leftFoot: [60, 146],
      rightKnee: [78, 122], rightFoot: [80, 146],
      dumbbellLeft: true, dumbbellRight: true
    }),
    peak: front({
      accent: "arms",
      head: [70, 36], neck: [70, 50], hip: [70, 96],
      leftShoulder: [54, 56], leftElbow: [32, 56], leftHand: [16, 56],
      rightShoulder: [86, 56], rightElbow: [108, 56], rightHand: [124, 56],
      leftKnee: [62, 122], leftFoot: [60, 146],
      rightKnee: [78, 122], rightFoot: [80, 146],
      dumbbellLeft: true, dumbbellRight: true
    })
  },
  {
    id: "shoulder-press",
    title: "Seated dumbbell shoulder press",
    names: ["Seated dumbbell shoulder press", "Shoulder press", "Overhead press", "Dumbbell shoulder press", "Seated shoulder press"],
    cues: [
      { label: "Setup", text: "Sit tall, bells at shoulders" },
      { label: "Motion", text: "Press up, lower with control" },
      { label: "Cue", text: "Ribs down, no lean" }
    ],
    start: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [74, 78], hand: [68, 58],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true
    }),
    peak: side({
      accent: "arms",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [64, 68], hip: [62, 106],
      elbow: [66, 42], hand: [66, 22],
      knee: [86, 118], foot: [90, 146],
      dumbbell: true
    })
  },
  {
    id: "relaxed-breathing",
    title: "Relaxed breathing",
    names: ["Relaxed breathing", "Cool-down relaxed breathing", "Diaphragmatic breathing", "Gentle belly breathing", "Easy back reset circuit", "Easy back reset"],
    cues: [
      { label: "Setup", text: "Sit or lie supported" },
      { label: "Motion", text: "Easy inhale, longer exhale" },
      { label: "Cue", text: "Shoulders stay relaxed" }
    ],
    start: side({
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [62, 68], hip: [62, 106],
      elbow: [70, 88], hand: [74, 104],
      knee: [86, 118], foot: [90, 146]
    }),
    peak: side({
      accent: "torso",
      gear: [{ type: "floor", y: 148 }, { type: "bench", x: 40, y: 108, w: 50, h: 8, leg: 32 }],
      head: [62, 48], neck: [62, 62], shoulder: [62, 68], hip: [62, 106],
      elbow: [74, 88], hand: [80, 104],
      knee: [86, 118], foot: [90, 146],
      marks: [{ type: "circle", at: [74, 86], r: 7, fill: ACCENT }]
    }),
    peakLabel: "Exhale"
  },
  {
    id: "run",
    title: "Run",
    names: ["Run", "Easy run", "Easy Run", "Quality run", "Long run", "Run session"],
    cues: [
      { label: "Setup", text: "Tall posture, easy start" },
      { label: "Motion", text: "Quick quiet steps" },
      { label: "Cue", text: "Keep the effort conversational" }
    ],
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [58, 74], hand: [50, 88],
      knee: [82, 116], foot: [92, 146],
      farArm: true, farShoulder: [70, 56], farElbow: [82, 72], farHand: [90, 86],
      farLeg: true, farHip: [68, 94], farKnee: [56, 118], farFoot: [46, 146]
    }),
    peak: side({
      accent: "legs",
      head: [74, 34], neck: [74, 48], shoulder: [74, 54], hip: [72, 90],
      elbow: [86, 70], hand: [96, 82],
      knee: [58, 108], foot: [48, 128],
      farArm: true, farShoulder: [74, 54], farElbow: [62, 72], farHand: [52, 86],
      farLeg: true, farHip: [72, 92], farKnee: [86, 118], farFoot: [98, 146]
    }),
    peakLabel: "Stride"
  }
];

const FAMILY_FALLBACKS = [
  { match: /trap.?3|y raise|lower.?trap/, id: "trap-3-raise" },
  { match: /goblet/, id: "goblet-squat" },
  { match: /split squat|lunge/, id: "split-squat" },
  { match: /squat/, id: "bodyweight-squat" },
  { match: /incline.*press|press.*incline/, id: "incline-dumbbell-press" },
  { match: /bench press|chest press|horizontal press/, id: "barbell-bench-press" },
  { match: /incline push/, id: "incline-push-up" },
  { match: /push.?up/, id: "push-up" },
  { match: /pull.?up|chin.?up|pulldown|vertical pull/, id: "pull-ups" },
  { match: /t.?bar|landmine/, id: "t-bar-row" },
  { match: /row|pulldown/, id: "cable-row" },
  { match: /hammer curl/, id: "hammer-curl" },
  { match: /curl/, id: "seated-biceps-curl" },
  { match: /pressdown|pushdown/, id: "triceps-pressdown" },
  { match: /triceps|extension/, id: "overhead-triceps-extension" },
  { match: /dip/, id: "bench-dips" },
  { match: /rdl|deadlift|hinge|good morning/, id: "romanian-deadlift" },
  { match: /back extension/, id: "back-extension" },
  { match: /bird.?dog/, id: "bird-dog" },
  { match: /dead.?bug/, id: "dead-bug" },
  { match: /step.?up/, id: "step-up" },
  { match: /tibialis|tib raise/, id: "tibialis-raise" },
  { match: /calf/, id: "calf-raise" },
  { match: /backward|retro walk|sled/, id: "backward-walking" },
  { match: /shoulder circle|shoulder roll/, id: "shoulder-circles" },
  { match: /march/, id: "march-on-the-spot" },
  { match: /crunch/, id: "cable-crunch" },
  { match: /child/, id: "childs-pose" },
  { match: /couch|hip.?flexor/, id: "hip-flexor-stretch" },
  { match: /hamstring/, id: "hamstring-stretch" },
  { match: /elephant/, id: "elephant-walk" },
  { match: /pigeon/, id: "pigeon-stretch" },
  { match: /side plank/, id: "side-plank" },
  { match: /suitcase|farmer|carry/, id: "suitcase" },
  { match: /plank|shoulder tap/, id: "plank-shoulder-taps" },
  { match: /curl.?up/, id: "mcgill-curl-up" },
  { match: /lateral raise|side raise/, id: "lateral-raise" },
  { match: /shoulder press|overhead press/, id: "shoulder-press" },
  { match: /breath/, id: "relaxed-breathing" },
  { match: /\brun\b|jog/, id: "run" }
];

const GUIDE_BY_ID = new Map(GUIDES.map((guide) => [guide.id, guide]));
const GUIDE_BY_NAME = new Map();
GUIDES.forEach((guide) => {
  guide.names.forEach((name) => {
    GUIDE_BY_NAME.set(normalizeGuideText(name), guide);
  });
});

function shortenCue(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= 42) return clean.replace(/[.]+$/, "");
  return `${clean.slice(0, 39).replace(/\s+\S*$/, "")}…`;
}

function cuesFromReference(reference) {
  const cues = [];
  const firstInstruction = shortenCue(reference?.instructions?.[0]);
  const motion = shortenCue(reference?.instructions?.[1] || reference?.instructions?.[2]);
  const key = shortenCue(reference?.cues?.[0]);
  if (firstInstruction) cues.push({ label: "Setup", text: firstInstruction });
  if (motion) cues.push({ label: "Motion", text: motion });
  if (key) cues.push({ label: "Cue", text: key });
  return cues.slice(0, 3);
}

function findGuide(title) {
  const base = baseGuideTitle(title);
  const key = normalizeGuideText(base);
  if (GUIDE_BY_NAME.has(key)) return GUIDE_BY_NAME.get(key);
  const haystack = normalizeGuideText(title);
  let best = null;
  for (const [name, guide] of GUIDE_BY_NAME.entries()) {
    if (name.length < 4) continue;
    if (haystack.includes(name) && (!best || name.length > best.name.length)) {
      best = { name, guide };
    }
  }
  if (best) return best.guide;
  const family = FAMILY_FALLBACKS.find((item) => item.match.test(haystack) || item.match.test(key));
  return family ? GUIDE_BY_ID.get(family.id) : null;
}

function movementGuideFor(title, reference = null) {
  const found = findGuide(title);
  const displayTitle = reference?.title || baseGuideTitle(title) || title;
  if (found) {
    return {
      id: found.id,
      title: displayTitle,
      cues: found.cues,
      peakLabel: found.peakLabel || "Peak",
      svg: renderGuideSvg({ ...found, title: displayTitle, peakLabel: found.peakLabel || "Peak" }),
      specific: true
    };
  }
  const cues = cuesFromReference(reference);
  const generic = {
    id: "generic-control",
    title: displayTitle,
    peakLabel: "Peak",
    start: side({
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [78, 78], hand: [86, 96],
      knee: [72, 120], foot: [74, 146]
    }),
    peak: side({
      accent: "near",
      head: [70, 36], neck: [70, 50], shoulder: [70, 56], hip: [70, 92],
      elbow: [86, 70], hand: [104, 62],
      knee: [72, 120], foot: [74, 146]
    })
  };
  return {
    id: generic.id,
    title: displayTitle,
    cues: cues.length ? cues : [
      { label: "Setup", text: "Set a stable start" },
      { label: "Motion", text: "Move with control" },
      { label: "Cue", text: "Stop if form breaks" }
    ],
    peakLabel: "Peak",
    svg: renderGuideSvg(generic),
    specific: false
  };
}

function listMovementGuides() {
  return GUIDES.map((guide) => ({
    id: guide.id,
    title: guide.title,
    names: guide.names.slice(),
    cues: guide.cues.map((cue) => ({ ...cue }))
  }));
}

const movementGuideApi = {
  movementGuideFor,
  listMovementGuides,
  normalizeGuideText,
  baseGuideTitle
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = movementGuideApi;
}
root.CoachLoopMovementGuides = movementGuideApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
