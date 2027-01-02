const state = {
  data: null,
  activeView: "today-view",
  todayOverrideActivityId: null,
  writeAccess: false
};

const elements = {
  backendStatus: document.querySelector("#backend-status"),
  writeAccessButton: document.querySelector("#write-access-button"),
  dateLabel: document.querySelector("#date-label"),
  goalSummary: document.querySelector("#goal-summary"),
  metricRequired: document.querySelector("#metric-required"),
  metricRuns: document.querySelector("#metric-runs"),
  metricStreak: document.querySelector("#metric-streak"),
  metricWeek: document.querySelector("#metric-week"),
  metricWeekBreak: document.querySelector("#metric-week-break"),
  tabButtons: [...document.querySelectorAll(".tab-button")],
  weightBanner: document.querySelector("#weight-banner"),
  weightTotal: document.querySelector("#weight-total"),
  views: [...document.querySelectorAll(".view")],
  refreshButton: document.querySelector("#refresh-button"),
  todaySwitchForm: document.querySelector("#today-switch-form"),
  todaySwitchSelect: document.querySelector("#today-switch-select"),
  clearSwitchButton: document.querySelector("#clear-switch-button"),
  todayList: document.querySelector("#today-list"),
  completeWorkout: document.querySelector("#complete-workout"),
  weekGrid: document.querySelector("#week-grid"),
  runDashboard: document.querySelector("#run-dashboard"),
  runHistory: document.querySelector("#run-history"),
  libraryGrid: document.querySelector("#library-grid"),
  activityTemplate: document.querySelector("#activity-template"),
  planImportForm: document.querySelector("#plan-import-form"),
  planJson: document.querySelector("#plan-json"),
  goalsForm: document.querySelector("#goals-form"),
  goalPrimary: document.querySelector("#goal-primary"),
  goalRaceDate: document.querySelector("#goal-race-date"),
  goalRunFrequency: document.querySelector("#goal-run-frequency"),
  goalStrengthFocus: document.querySelector("#goal-strength-focus"),
  goalBackHealth: document.querySelector("#goal-back-health"),
  goalRecovery: document.querySelector("#goal-recovery"),
  planningPeriodsList: document.querySelector("#planning-periods-list"),
  planningPeriodForm: document.querySelector("#planning-period-form"),
  planningPeriodId: document.querySelector("#planning-period-id"),
  planningPeriodTitle: document.querySelector("#planning-period-title"),
  planningPeriodStart: document.querySelector("#planning-period-start"),
  planningPeriodEnd: document.querySelector("#planning-period-end"),
  planningPeriodReason: document.querySelector("#planning-period-reason"),
  planningPeriodLoad: document.querySelector("#planning-period-load"),
  planningPeriodNotes: document.querySelector("#planning-period-notes"),
  planningPeriodCancel: document.querySelector("#planning-period-cancel"),
  coachNotesForm: document.querySelector("#coach-notes-form"),
  coachNotes: document.querySelector("#coach-notes"),
  coachMemoriesList: document.querySelector("#coach-memories-list"),
  coachMemoryForm: document.querySelector("#coach-memory-form"),
  coachMemoryId: document.querySelector("#coach-memory-id"),
  coachMemoryKey: document.querySelector("#coach-memory-key"),
  coachMemoryKind: document.querySelector("#coach-memory-kind"),
  coachMemoryCategory: document.querySelector("#coach-memory-category"),
  coachMemoryText: document.querySelector("#coach-memory-text"),
  coachMemoryCancel: document.querySelector("#coach-memory-cancel"),
  actualsForm: document.querySelector("#actuals-form"),
  actualsJson: document.querySelector("#actuals-json"),
  actualsList: document.querySelector("#actuals-list"),
  gearGrid: document.querySelector("#gear-grid"),
  gearForm: document.querySelector("#gear-form"),
  gearJson: document.querySelector("#gear-json"),
  coachSummary: document.querySelector("#coach-summary"),
  copySummaryButton: document.querySelector("#copy-summary-button"),
  unlockModal: document.querySelector("#unlock-modal"),
  unlockForm: document.querySelector("#unlock-form"),
  unlockPassword: document.querySelector("#unlock-password"),
  unlockError: document.querySelector("#unlock-error"),
  unlockCancel: document.querySelector("#unlock-cancel"),
  movementSheet: document.querySelector("#movement-sheet"),
  movementSheetBody: document.querySelector("#movement-sheet-body"),
  movementSheetClose: document.querySelector("#movement-sheet-close"),
  message: document.querySelector("#message")
};

let unlockResolver = null;
const EXERCISE_DRAFT_PREFIX = "coach_loop_exercise_log_draft:";
const EXERCISE_UNCHECKED_PREFIX = "coach_loop_exercise_unchecked:";
const activeAutosaveFlushers = new Set();
let dateRefreshInProgress = false;
// Per-card expand/collapse override in the Week view. Unset = default
// (today's workout expanded, everything else collapsed).
const weekCardExpanded = new Map();

const movementCatalog = [
  {
    match: /split squat|atg split/i,
    title: "Split squat",
    description: "A loaded or bodyweight single-leg pattern for hip, knee, and ankle range. Keep the movement controlled, use support as needed, and treat it as quality range work rather than a max-effort lift.",
    videoId: "qfpkwZlG-cs",
    alternatives: ["ATG split squat", "Split squat stretch", "Supported split squat", "Rear-foot elevated split squat"]
  },
  {
    match: /couch stretch/i,
    title: "Couch stretch",
    description: "A hip-flexor and quad mobility drill that supports stride mechanics and back-friendly posture. Start gently and keep the ribs stacked instead of arching through the low back.",
    videoId: "7bW0dBwB7Dc",
    alternatives: ["Couch stretch", "Active couch stretch", "Hip flexor stretch"]
  },
  {
    match: /bird dog/i,
    title: "Bird dog",
    description: "A low-back-friendly trunk control drill. Move slowly, keep the pelvis quiet, and prioritize crisp reps over range.",
    videoId: "",
    alternatives: ["Bird dog", "Dead bug", "McGill curl-up", "Side plank"]
  },
  {
    match: /backward walk|sled/i,
    title: "Backward walk or sled",
    description: "A knee- and lower-body warmup that can build quad and tendon capacity with low joint impact. Keep steps smooth and posture tall.",
    videoId: "",
    alternatives: ["Backward walk", "Backward sled", "Treadmill backward walk", "Bike warmup"]
  },
  {
    match: /hip hinge|deadlift|rdl/i,
    title: "Hip hinge",
    description: "A posterior-chain strength pattern. The key is moving from the hips with a stable trunk, not chasing depth through the back.",
    videoId: "",
    alternatives: ["Hip hinge", "Romanian deadlift", "Kettlebell deadlift", "Cable pull-through"]
  },
  {
    match: /calf raise/i,
    title: "Calf raise",
    description: "A lower-leg strength drill that supports running durability. Use full control at the top and bottom rather than bouncing.",
    videoId: "",
    alternatives: ["Calf raise", "Single-leg calf raise", "Seated calf raise"]
  },
  {
    match: /curl|biceps|hammer/i,
    title: "Curl",
    description: "An arm-growth accessory. Keep the shoulder quiet, control the lowering phase, and choose a load that lets the target muscle do the work.",
    videoId: "",
    alternatives: ["Curl", "Dumbbell curl", "Barbell curl", "EZ-bar curl", "Hammer curl", "Incline dumbbell curl"]
  },
  {
    match: /press|bench|triceps|extension/i,
    title: "Pressing or triceps work",
    description: "Upper-body strength work. Keep the setup stable and avoid turning accessory work into a back-extension exercise.",
    videoId: "",
    alternatives: ["Bench press", "Dumbbell bench press", "Incline press", "Push-up", "Overhead press", "Triceps pressdown", "Overhead triceps extension"]
  },
  {
    match: /row|pull|chin|pull-up/i,
    title: "Pulling work",
    description: "Back and arm strength work. Keep the torso supported when possible and finish reps with control rather than momentum.",
    videoId: "",
    alternatives: ["Chest-supported row", "Dumbbell row", "Cable row", "Lat pulldown", "Pull-up", "Chin-up"]
  },
  {
    match: /run|warmup|cooldown|interval|tempo/i,
    title: "Run session",
    description: "A running workout in the half-marathon build. The critical movement is relaxed, repeatable mechanics: easy effort on easy days, controlled effort on quality days, and restraint on long runs.",
    videoId: ""
  }
];

function formatDate(value, options = {}) {
  if (!value) return "-";
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat(undefined, {
    weekday: options.weekday || "short",
    month: "short",
    day: "numeric"
  }).format(date);
}

function streakBreakLabel(breaking) {
  if (!breaking || typeof breaking !== "object") return "";
  const dateKey = String(breaking.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "";
  const when = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${dateKey}T12:00:00`));
  const title = String(breaking.title || "").trim();
  return title ? `last miss: ${when} · ${title}` : `last miss: ${when}`;
}

function todayKey() {
  return localDateKey();
}

function dateKeyFromDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(dateKey, days) {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dateKeyFromDate(date);
}

function updateWriteAccessUi() {
  elements.writeAccessButton.textContent = state.writeAccess ? "Saves unlocked" : "Unlock saves";
  elements.writeAccessButton.classList.toggle("is-active", state.writeAccess);
  elements.writeAccessButton.title = state.writeAccess
    ? "This browser has an active Coach Loop owner session."
    : "Unlock saves with your Coach Loop owner password.";
}

async function refreshWriteSession() {
  const session = await api("/api/session");
  state.writeAccess = Boolean(session.authenticated);
  updateWriteAccessUi();
}

async function requestWriteAccess() {
  if (state.writeAccess) return true;
  elements.unlockError.textContent = "";
  elements.unlockPassword.value = "";
  elements.unlockModal.hidden = false;
  window.setTimeout(() => elements.unlockPassword.focus(), 0);
  return new Promise((resolve) => {
    unlockResolver = resolve;
  });
}

function closeUnlockModal(success = false) {
  elements.unlockModal.hidden = true;
  elements.unlockPassword.value = "";
  if (unlockResolver) unlockResolver(success);
  unlockResolver = null;
}

async function submitUnlockPassword(password) {
  const response = await fetch("/api/session/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Unable to unlock saves");
  state.writeAccess = true;
  updateWriteAccessUi();
  setMessage("Saves unlocked.");
  return true;
}

async function lockWriteAccess(message = "Saves locked.", isError = false) {
  try {
    await fetch("/api/session/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
  } finally {
    state.writeAccess = false;
    updateWriteAccessUi();
    setMessage(message, isError);
  }
}

async function api(path, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const isWrite = !["GET", "HEAD"].includes(method);
  const attempts = isWrite ? 3 : 1;
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await apiOnce(path, options);
    } catch (error) {
      lastError = error;
      // The store already waits through a burst. One more try covers a lock
      // left behind by a crashed save. Anything else is a real failure.
      const retryable = isWrite && /store is busy/i.test(error && error.message || "");
      if (!retryable || attempt === attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function apiOnce(path, options = {}) {
  const { headers = {}, retryAuth = true, ...fetchOptions } = options;
  const method = String(fetchOptions.method || "GET").toUpperCase();
  const isWrite = !["GET", "HEAD"].includes(method);
  if (isWrite && !state.writeAccess) {
    const unlocked = await requestWriteAccess();
    if (!unlocked) throw new Error("Saves are locked.");
  }
  const response = await fetch(path, {
    ...fetchOptions,
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      ...headers
    }
  });
  const payload = await response.json();
  if (response.status === 401 && path !== "/api/session" && retryAuth !== false) {
    state.writeAccess = false;
    updateWriteAccessUi();
    setMessage(isWrite ? "Your save session expired. Unlock saves and retry." : "Unlock Coach Loop to view your data.", true);
    const unlocked = await requestWriteAccess();
    if (unlocked) {
      return api(path, { ...options, retryAuth: false });
    }
  }
  if (!response.ok) throw new Error(payload.error || "Request failed");
  if (isWrite) state.storageWarning = (payload.storage_warnings || []).join(" ");
  return payload;
}

function setMessage(message, isError = false) {
  elements.message.textContent = [message, state.storageWarning].filter(Boolean).join(" ");
  elements.message.classList.toggle("is-error", isError);
  if (message) {
    window.clearTimeout(setMessage.timer);
    setMessage.timer = window.setTimeout(() => {
      elements.message.textContent = "";
      elements.message.classList.remove("is-error");
    }, state.storageWarning ? 15000 : 4500);
  }
}

function setBackendStatus(connected) {
  elements.backendStatus.classList.toggle("is-connected", connected);
  elements.backendStatus.lastChild.textContent = connected ? " Connected" : " Offline";
}

function activePlan() {
  return state.data?.active_plan || null;
}

function activities() {
  return activePlan()?.activities || [];
}

function summarizeGoals(goals) {
  if (!goals) return "No goals set yet.";
  const pieces = [
    goals.primary,
    goals.run_frequency_per_week ? `${goals.run_frequency_per_week} runs/week` : null,
    Array.isArray(goals.strength_focus) ? goals.strength_focus.join(", ") : goals.strength_focus,
    goals.back_health
  ].filter(Boolean);
  return pieces.join(" · ");
}

function updateOverview() {
  const plan = activePlan();
  const items = activities();
  const required = items.filter((activity) => activity.required_or_optional === "required" && !activity.excused_by_planning_period);
  const completed = required.filter((activity) => activity.completion?.completed);
  const runs = items.filter((activity) => activity.type === "run");

  elements.dateLabel.textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(new Date());
  elements.goalSummary.textContent = state.data?.review_environment ? "Review preview · separate sample data; your live workout history is unchanged." : summarizeGoals(state.data?.goals);
  elements.metricRequired.textContent = `${completed.length}/${required.length}`;
  elements.metricRuns.textContent = String(runs.length);
  elements.metricStreak.textContent = String(state.data?.streak?.days_without_miss || 0);
  elements.metricWeek.textContent = String(state.data?.streak?.weeks_without_miss || 0);
  if (elements.metricWeekBreak) {
    const breakLabel = streakBreakLabel(state.data?.streak?.breaking_miss);
    elements.metricWeekBreak.hidden = !breakLabel;
    elements.metricWeekBreak.textContent = breakLabel;
  }

  const weightMoved = items.reduce((sum, activity) =>
    sum + Object.values(activity.exercise_logs || {}).reduce((subtotal, log) => subtotal + exerciseLogVolume(log), 0), 0);
  elements.weightBanner.hidden = !weightMoved;
  elements.weightTotal.textContent = Math.round(weightMoved).toLocaleString();
}

function youtubeSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} exercise form`)}`;
}

function normalizedMovementLookupKey(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function youtubeVideoId(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || "";
    if (url.hostname.endsWith("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v") || "";
      const parts = url.pathname.split("/").filter(Boolean);
      if (["shorts", "embed"].includes(parts[0])) return parts[1] || "";
    }
  } catch {
    return "";
  }
  return "";
}

function glossaryMovementReference(title) {
  const lookup = normalizedMovementLookupKey(baseExerciseTitle(title));
  const entry = (state.data?.exercise_glossary || []).find((item) => (
    [item.canonical_name, ...(item.aliases || [])]
      .some((name) => normalizedMovementLookupKey(name) === lookup)
  ));
  if (!entry) return null;
  const videoUrl = entry.video_url || "";
  return {
    title: entry.canonical_name,
    description: entry.description,
    instructions: entry.instructions || [],
    cues: entry.cues || [],
    cautions: entry.cautions || [],
    sourceTitle: entry.source_title || "Source",
    sourcePublisher: entry.source_publisher || "",
    sourceUrl: entry.source_url || videoUrl,
    videoUrl,
    videoId: youtubeVideoId(videoUrl || entry.source_url),
    alternatives: entry.aliases || []
  };
}

function movementReference(title) {
  return glossaryMovementReference(title) || movementCatalog.find((item) => item.match.test(title)) || {
    title: baseExerciseTitle(title) || title,
    description: "Use controlled reps, a setup that respects your back, and a load or pace that matches the day’s intent.",
    videoId: "",
    alternatives: [title]
  };
}

function normalizedExerciseKey(title) {
  const reference = movementReference(title);
  return reference.title.toLowerCase();
}

function subtaskIsNote(subtask) {
  const kind = String(subtask.kind || subtask.type || "").toLowerCase();
  const title = String(subtask.title || "");
  return kind === "note" || /^timer\s*:/i.test(title) || /^note\s*:/i.test(title);
}

function exerciseLogMode(title, explicitMode) {
  return resolveExerciseLogMode(title, explicitMode);
}

function exerciseHistory() {
  const logs = state.data?.exercise_logs || {};
  const feedbackById = state.data?.feedback || {};
  const listed = Array.isArray(state.data?.plans)
    ? state.data.plans.filter((plan) => Array.isArray(plan?.activities) && plan.activities.length)
    : [];
  const plans = listed.length ? listed : (activePlan() ? [activePlan()] : []);
  const seen = new Set();
  const rows = [];
  for (const plan of plans) {
    for (const activity of plan.activities || []) {
      if (!activity?.activity_id || seen.has(activity.activity_id)) continue;
      seen.add(activity.activity_id);
      rows.push({
        activity_id: activity.activity_id,
        date: activity.date,
        subtasks: activity.subtasks || [],
        exercise_logs: activity.exercise_logs || logs[activity.activity_id] || {},
        feedback: activity.feedback || feedbackById[activity.activity_id] || null
      });
    }
  }
  return rows;
}

function guidanceForExercise(activity, exercise, savedLog, draft) {
  const savedNumbers = logHasStrengthData(savedLog);
  return exerciseGuidance({
    history: exerciseHistory(),
    activity,
    title: exercise.title,
    explicitMode: exercise.logMode,
    progression: exercise.progression,
    glossary: state.data?.exercise_glossary || [],
    suppressPrefill: Boolean(draft) || savedNumbers
  });
}

function restoreScrollPosition(x, y) {
  if ((window.scrollX || 0) === x && (window.scrollY || 0) === y) return;
  if (typeof window.scrollTo !== "function") return;
  try {
    window.scrollTo(x, y);
  } catch {
    // Some test environments do not implement scrolling.
  }
}

function captureTodayEditingField() {
  const active = document.activeElement;
  if (!active || typeof active.closest !== "function" || !elements.todayList?.contains(active)) return null;
  if (!["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return null;
  const type = String(active.getAttribute("type") || "").toLowerCase();
  if (["button", "submit", "reset", "checkbox", "radio", "file", "hidden"].includes(type)) return null;
  const name = active.getAttribute("name") || "";
  if (!name) return null;
  let selectionStart = null;
  let selectionEnd = null;
  try {
    if (typeof active.selectionStart === "number") {
      selectionStart = active.selectionStart;
      selectionEnd = active.selectionEnd;
    }
  } catch {
    // Selects and some input types do not expose a caret.
  }
  return {
    activityId: active.closest("[data-activity-id]")?.dataset.activityId || "",
    exerciseId: active.closest("[data-exercise-id]")?.dataset.exerciseId || "",
    name,
    selectionStart,
    selectionEnd
  };
}

function restoreTodayEditingField(snapshot) {
  if (!snapshot?.name || !elements.todayList) return;
  const card = [...elements.todayList.querySelectorAll("[data-activity-id]")]
    .find((node) => node.dataset.activityId === snapshot.activityId);
  if (!card) return;
  const scope = snapshot.exerciseId
    ? [...card.querySelectorAll("[data-exercise-id]")].find((node) => node.dataset.exerciseId === snapshot.exerciseId)
    : card;
  if (!scope) return;
  const field = [...scope.querySelectorAll("input, textarea, select")]
    .find((control) => control.getAttribute("name") === snapshot.name);
  if (!field) return;
  restoringTodayEditingField = true;
  try {
    try {
      field.focus({ preventScroll: true });
    } catch {
      try {
        field.focus();
      } catch {
        // The rebuilt control can be unfocusable in some test environments.
      }
    }
    if (snapshot.selectionStart == null || typeof field.setSelectionRange !== "function") return;
    try {
      field.setSelectionRange(snapshot.selectionStart, snapshot.selectionEnd ?? snapshot.selectionStart);
    } catch {
      // Non-text controls reject a selection range.
    }
  } finally {
    restoringTodayEditingField = false;
  }
}

function restoreTodayEditingViewport(scrollX, scrollY, editing) {
  restoreScrollPosition(scrollX, scrollY);
  restoreTodayEditingField(editing);
}

function preserveViewportDuring(fn) {
  const x = window.scrollX || 0;
  const y = window.scrollY || 0;
  fn();
  const restore = () => {
    const delta = Math.abs((window.scrollY || 0) - y) + Math.abs((window.scrollX || 0) - x);
    // Ignore a real jump such as the keyboard opening. Pull back the small
    // nudges that layout and scroll anchoring cause while a value changes.
    if (delta > 0 && delta < 80) restoreScrollPosition(x, y);
  };
  restore();
  window.requestAnimationFrame(restore);
}

function formatDuration(seconds) {
  const value = Number(seconds || 0);
  if (!value) return "";
  return value % 60 === 0 ? `${value / 60} min` : `${value} sec`;
}

function movementOptions(title) {
  const base = baseExerciseTitle(title);
  const reference = movementReference(title);
  return [...new Set([base, ...(reference.alternatives || []), reference.title].filter(Boolean))];
}

function lastExerciseLogFor(activity, exercise) {
  const previous = previousStrengthSession({
    history: exerciseHistory(),
    activity,
    title: exercise.title,
    glossary: state.data?.exercise_glossary || []
  });
  if (!previous?.log) return null;
  return { ...previous.log, date: previous.date };
}

function lastExerciseLogText(log, title, compact) {
  if (!log) return "";
  const reps = formatLoggedReps(log.reps, title || log.title, confirmedWeightBasis(log));
  const loggedWeight = formatLoggedWeight(log, title || log.title, (value) => compactNumber(value, 2));
  if (compact) {
    const duration = formatDuration(log.duration_seconds);
    const side = duration && isUnilateralExercise(title) ? `/${unilateralSideUnit(title)}` : "";
    // "10/arm" leaves room for "lb/side" on a narrow phone.
    const amount = duration ? duration + side : reps?.replace(" reps/", "/");
    const count = log.sets ? (amount ? `${log.sets} × ${amount}` : `${log.sets} sets`) : amount;
    const weight = Number(log.weight_lbs) ? loggedWeight : "";
    const summary = [weight, count].filter(Boolean).join(" · ");
    return summary ? `Last: ${summary}` : "";
  }
  const pieces = [
    loggedWeight,
    log.sets ? `${log.sets} sets` : null,
    reps
  ].filter(Boolean);
  return pieces.length ? `Last: ${pieces.join(" · ")}` : "";
}

function selectNumericFieldValue(input) {
  if (!input || document.activeElement !== input) return;
  const length = String(input.value || "").length;
  try {
    if (typeof input.setSelectionRange === "function") {
      input.setSelectionRange(0, length);
      return;
    }
  } catch {
    // Some mobile browsers reject a range until the field is fully focused.
  }
  try {
    input.select();
  } catch {
    // Ignore selection failures on controls that do not support it.
  }
}

function attachSelectAllOnNumericFocus(input) {
  if (!input || input.dataset.selectAllBound === "true") return;
  input.dataset.selectAllBound = "true";
  let pointerSelecting = false;
  let selectTimers = [];

  function clearSelectTimers() {
    selectTimers.forEach((id) => window.clearTimeout(id));
    selectTimers = [];
  }

  function scheduleSelectAll() {
    if (restoringTodayEditingField) return;
    selectNumericFieldValue(input);
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => selectNumericFieldValue(input));
    }
    // iOS Safari places the caret after focus and can clear a selection on
    // mouseup/touchend, so re-apply select-all across the tap sequence.
    [0, 40, 80].forEach((delay) => {
      selectTimers.push(window.setTimeout(() => selectNumericFieldValue(input), delay));
    });
  }

  input.addEventListener("pointerdown", () => {
    pointerSelecting = true;
  });
  input.addEventListener("touchstart", () => {
    pointerSelecting = true;
  }, { passive: true });
  input.addEventListener("focus", () => {
    if (restoringTodayEditingField) return;
    scheduleSelectAll();
  });
  input.addEventListener("mouseup", (event) => {
    if (restoringTodayEditingField) return;
    if (!pointerSelecting && document.activeElement !== input) return;
    event.preventDefault();
    scheduleSelectAll();
    pointerSelecting = false;
  });
  input.addEventListener("touchend", () => {
    if (restoringTodayEditingField) return;
    scheduleSelectAll();
    pointerSelecting = false;
  });
  input.addEventListener("blur", () => {
    pointerSelecting = false;
    clearSelectTimers();
  });
}

function workoutLibraryDescription(activity) {
  const title = String(activity.title || "").toLowerCase();
  const type = String(activity.type || "").toLowerCase();
  if (type === "run" && title.includes("long")) {
    return "The long run is the anchor workout for the half-marathon build. Keep the effort easy enough to finish feeling like you could continue, and use the imported HR, pace, and splits afterward to check whether endurance is building without excess strain.";
  }
  if (type === "run" && title.includes("quality")) {
    return "The quality run adds controlled faster work without turning the week into a race. The goal is to touch speed or hills while keeping form relaxed and recovery intact for the next run.";
  }
  if (type === "run") {
    return "Easy runs build aerobic volume and running durability. The useful signal is consistency: distance completed, conversational effort, stable heart rate, and no back flare afterward.";
  }
  if (type === "lift" && title.includes("lower")) {
    return "Lower-body maintenance keeps strength and tissue capacity online while the running volume grows. Keep it crisp and submaximal so it supports the half-marathon goal instead of competing with it.";
  }
  if (type === "lift" && (title.includes("upper") || title.includes("arms"))) {
    return "Upper-body and arm work gives you strength and hypertrophy stimulus with limited interference to running. Use stable positions, controlled tempo, and stop short of reps that make your back compensate.";
  }
  if (title.includes("back")) {
    return "Back-health work is there to keep movement quality high and symptoms quiet. Treat it as daily capacity practice: controlled, repeatable, and never forced through pain.";
  }
  return "This workout supports the broader plan by filling a specific role in the week. Use the target, equipment, and key movements below to understand what matters most before you start.";
}

function uniqueWorkoutLibraryItems() {
  const map = new Map();
  activities().forEach((activity) => {
    const key = `${activity.type}:${activity.title}`.toLowerCase();
    const existing = map.get(key);
    const subtasks = activity.subtasks || [];
    if (!existing) {
      map.set(key, {
        ...activity,
        dates: [activity.date],
        subtasks: [...subtasks]
      });
      return;
    }
    existing.dates.push(activity.date);
    subtasks.forEach((subtask) => {
      if (!existing.subtasks.some((item) => item.title === subtask.title)) existing.subtasks.push(subtask);
    });
  });
  return [...map.values()].sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title));
}

function compactNumber(value, decimals = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Number(number.toFixed(decimals)).toLocaleString();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function average(values) {
  const usable = values.map(Number).filter(Number.isFinite);
  if (!usable.length) return null;
  return usable.reduce((sum, value) => sum + value, 0) / usable.length;
}

function dateDaysApart(start, end) {
  const startDate = new Date(`${start}T12:00:00`);
  const endDate = new Date(`${end}T12:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0;
  return Math.round((endDate - startDate) / 86400000);
}

function formatPaceFromActual(actual) {
  const distance = Number(actual?.distance_miles || 0);
  const duration = Number(actual?.duration_minutes || 0);
  if (!distance || !duration) return null;
  const paceMinutes = duration / distance;
  const minutes = Math.floor(paceMinutes);
  const seconds = Math.round((paceMinutes - minutes) * 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}/mi`;
}

function compactQuantity(quantity) {
  if (!quantity || quantity.qty === undefined || quantity.qty === null) return null;
  const value = compactNumber(quantity.qty, 2);
  return value ? `${value}${quantity.units ? ` ${quantity.units}` : ""}` : null;
}

function activityUsesExerciseVolume(activity) {
  return ["lift", "strength"].includes(String(activity.type || "").toLowerCase());
}

function exerciseLogSignature(payload) {
  return JSON.stringify({
    title: String(payload.title ?? ""),
    weight_lbs: String(payload.weight_lbs ?? ""),
    // 90 total and 90 per side are different entries; blank and 0 are not.
    weight_basis: Number(payload.weight_lbs) > 0 ? normalizeWeightBasis(payload.weight_basis) || "total" : "",
    // Typing a flagged number again confirms it, so that is a change to save.
    weight_review: Number(payload.weight_lbs) > 0 ? String(payload.weight_review ?? "") : "",
    sets: String(payload.sets ?? ""),
    reps: String(payload.reps ?? ""),
    duration_seconds: String(payload.duration_seconds ?? "")
  });
}

function exerciseDraftKey(activityId, exerciseId) {
  return `${EXERCISE_DRAFT_PREFIX}${activityId}:${exerciseId}`;
}

function readExerciseDraft(activityId, exerciseId) {
  try {
    const raw = window.localStorage.getItem(exerciseDraftKey(activityId, exerciseId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Drafts left by an older version have no weight_basis and hold a total.
// Convert them once, by the same rules the server uses for saved logs.
function upgradeExerciseDraft(activityId, exercise, savedLog) {
  const draft = readExerciseDraft(activityId, exercise.exercise_id);
  if (!draft || typeof draft !== "object" || normalizeWeightBasis(draft.weight_basis)) return draft;
  const upgraded = withExerciseWeightBasis({
    ...draft,
    confirmed_weight_basis: confirmedWeightBasis(savedLog, draft)
  }, exercise.title);
  if (upgraded.weight_lbs !== undefined) upgraded.weight_lbs = String(upgraded.weight_lbs ?? "");
  writeExerciseDraft(activityId, upgraded);
  return upgraded;
}

let exerciseDraftOwnerSeq = 0;
let restoringTodayEditingField = false;
const autoCompleteInFlight = new Set();
const autoCompleteFailed = new Set();

function autoCompleteAttemptKey(activityId, exerciseId) {
  return `${activityId}:${exerciseId}`;
}

async function persistExerciseAutoComplete(activityId, exerciseId) {
  const key = autoCompleteAttemptKey(activityId, exerciseId);
  if (autoCompleteFailed.has(key)) return false;
  if (autoCompleteInFlight.has(key)) return null;
  autoCompleteInFlight.add(key);
  try {
    const saved = await updateActivity(activityId, {
      subtask_id: exerciseId,
      completed: true
    }, { rerender: false });
    if (!saved) autoCompleteFailed.add(key);
    return saved;
  } finally {
    autoCompleteInFlight.delete(key);
  }
}

function nextExerciseDraftOwner() {
  exerciseDraftOwnerSeq += 1;
  return `card-${exerciseDraftOwnerSeq}-${Math.random().toString(36).slice(2, 10)}`;
}

function writeExerciseDraft(activityId, payload, owner) {
  try {
    // draft_owner records which card wrote this shared draft. It stays in
    // local storage only; exercise saves post controls.payload(), not this record.
    const record = owner ? { ...payload, draft_owner: owner } : { ...payload };
    window.localStorage.setItem(exerciseDraftKey(activityId, payload.exercise_id), JSON.stringify(record));
  } catch {
    // Drafting is a fallback for flaky mobile saves; failed storage should not block entry.
  }
}

function exerciseDraftFields(draft) {
  if (!draft || typeof draft !== "object") return {};
  const { draft_owner, ...fields } = draft;
  return fields;
}

function savedExerciseLogSignature(activityId, exerciseId) {
  const activity = activities().find((item) => item.activity_id === activityId);
  const saved = activity?.exercise_logs?.[exerciseId];
  if (!saved || typeof saved !== "object" || !Object.keys(saved).length) return null;
  return exerciseLogSignature(saved);
}

// The shared draft may belong to the other copy of this exercise. An
// equal-signature flush may drop it when this card wrote it — the user
// returned to this card's own baseline — or when it already matches the saved
// log. Another card's unsaved value can equal this card's stale baseline and
// must stay so a reload can restore it.
function shouldClearRevertedExerciseDraft(activityId, exerciseId, stored, signature, owner) {
  if (!stored || exerciseLogSignature(stored) !== signature) return false;
  if (stored.draft_owner && stored.draft_owner === owner) return true;
  const savedSignature = savedExerciseLogSignature(activityId, exerciseId);
  return savedSignature !== null && savedSignature === signature;
}

function clearExerciseDraft(activityId, exerciseId) {
  try {
    window.localStorage.removeItem(exerciseDraftKey(activityId, exerciseId));
  } catch {
    // Ignore local storage cleanup failures.
  }
}

function feedbackSignature(payload) {
  return JSON.stringify({
    difficulty: payload.difficulty ?? "",
    back_pain: payload.back_pain ?? "",
    notes: payload.notes ?? "",
    actual_duration_minutes: payload.actual_duration_minutes ?? "",
    timing_status: payload.timing_status ?? "unknown"
  });
}

function setAutosaveStatus(status, text, className = "") {
  preserveViewportDuring(() => {
    status.textContent = text;
    status.className = `autosave-status${className ? ` ${className}` : ""}`;
  });
}

function createExerciseNumberField(exercise, name, labelText, options = {}) {
  const label = document.createElement("label");
  label.textContent = labelText;
  if (options.title) label.title = options.title;

  const input = document.createElement("input");
  input.name = name;
  // type=text avoids the iOS Safari bug where type=number scrolls the page as the value changes.
  input.type = "text";
  input.inputMode = options.inputMode || "numeric";
  input.enterKeyHint = "done";
  input.autocapitalize = "off";
  input.autocomplete = "off";
  input.spellcheck = false;
  if (options.placeholder) input.placeholder = options.placeholder;
  input.setAttribute("aria-label", options.ariaLabel);
  input.value = options.value ?? "";
  attachSelectAllOnNumericFocus(input);
  label.append(input);

  return { label, input };
}

function suggestedFieldValue(saved, suggested) {
  if (saved !== undefined && saved !== null && saved !== "") return { value: saved, suggested: false };
  if (suggested !== undefined && suggested !== null && suggested !== "") return { value: suggested, suggested: true };
  return { value: "", suggested: false };
}

function sameMovementTitle(loggedTitle, prescribedTitle) {
  const logged = String(loggedTitle || "").trim();
  if (!logged) return true;
  const glossary = state.data?.exercise_glossary || [];
  return exerciseIdentityKey(logged, glossary) === exerciseIdentityKey(prescribedTitle, glossary);
}

function compactExerciseHeading(swap, prescription) {
  const heading = document.createElement("label");
  heading.className = "exercise-swap-label";
  const name = document.createElement("span");
  name.className = "exercise-name";
  name.textContent = baseExerciseTitle(swap.value) || swap.value;
  heading.append(name);
  const cue = exerciseTargetCue(prescription);
  if (cue) {
    const target = document.createElement("span");
    target.className = "exercise-target";
    target.textContent = cue;
    heading.append(target);
  }
  // The native picker fills the wrapping title. Its label shows keyboard focus.
  swap.setAttribute("aria-label", `Swap exercise, ${name.textContent}`);
  swap.setAttribute("aria-description", prescription);
  heading.append(swap);
  const tools = document.createElement("div");
  tools.className = "exercise-tools";
  tools.append(createLibraryJumpButton(swap.value, prescription));
  return [heading, tools];
}

function createExerciseLogControls(activity, exercise, log = {}, guidance = {}) {
  const prefill = guidance.prefill || null;
  // Equivalence recovers the prescription ("Wall sit" keeps "Wall sit — 3x30 sec"
  // for the duration fields). A saved selector title is what gets shown and saved,
  // including an equipment change such as barbell curl to dumbbell curl.
  const loggedTitle = String(log.title || "").trim();
  const sameMovement = sameMovementTitle(loggedTitle, exercise.title);
  const prescriptionTitle = !loggedTitle || sameMovement ? exercise.title : loggedTitle;
  const shortTitle = baseExerciseTitle(exercise.title);
  const selectedTitle = loggedTitle || shortTitle || exercise.title;
  const swap = document.createElement("select");
  swap.name = "title";
  const options = new Set([selectedTitle, ...movementOptions(selectedTitle)]);
  if (exercise.compact && shortTitle && selectedTitle !== shortTitle) {
    movementOptions(shortTitle).forEach((title) => options.add(title));
  }
  options.forEach((optionTitle) => {
    const option = document.createElement("option");
    option.value = optionTitle;
    option.textContent = optionTitle;
    option.selected = optionTitle === selectedTitle;
    swap.append(option);
  });

  const mode = exerciseLogMode(prescriptionTitle, exercise.logMode);
  const prescription = parseSetRepPrescription(prescriptionTitle);
  const repRange = parseRepRange(prescriptionTitle);
  const sideTitle = sidednessTitle({
    prescriptionTitle,
    selectedTitle: loggedTitle || selectedTitle
  });
  const confirmedBasis = confirmedWeightBasis(log);
  const unilateral = repsArePerSide(sideTitle, confirmedBasis);
  const repsLabel = unilateralRepsLabel(sideTitle, confirmedBasis);
  const untouched = !fieldIsFilled(log.weight_lbs)
    && !fieldIsFilled(log.sets)
    && !fieldIsFilled(log.reps)
    && !Number(log.duration_seconds || 0);
  const timedMode = mode === "timed" || mode === "loaded-timed";
  const prescribedDuration = untouched && timedMode ? parseDurationPrescription(prescriptionTitle) : null;
  const prescribedRounds = untouched && timedMode ? parseRoundPrescription(prescriptionTitle) : null;
  const prescribedLoad = untouched && mode === "loaded-timed" ? parseLoadPrescription(prescriptionTitle) : null;
  const lastDuration = timedMode ? durationFieldsFromSeconds(prefill?.duration_seconds) : null;
  const suggestedDuration = lastDuration || prescribedDuration;
  const suggestedRounds = prefill?.sets || prescribedRounds || (suggestedDuration ? "1" : "");
  // A saved total that could not be split stays visible as a placeholder. A
  // flagged total is saved back untouched, with its reason, until somebody
  // types a weight. That holds through drafts, reloads, and swaps.
  const cardBasis = confirmedBasis || weightBasisForTitle(sideTitle);
  const weightPerSide = cardBasis === "per_side";
  const hasWeight = Number(log.weight_lbs) > 0;
  const savedWeight = hasWeight && !confirmedBasis ? weightForTitle(log, sideTitle, exercise.title) : log.weight_lbs;
  const unsplitTotal = hasWeight && savedWeight === null ? String(log.weight_lbs) : "";
  const weightReview = hasWeight && (log.weight_review || (unsplitTotal && ambiguousTotalReason(log, exercise.title)));
  let weightRetyped = false;
  const weightValue = unsplitTotal
    ? { value: "", suggested: false }
    : suggestedFieldValue(savedWeight, prefill?.weight_lbs || prescribedLoad);
  const setsValue = suggestedFieldValue(log.sets, timedMode ? suggestedRounds : prefill?.sets);
  const repsValue = suggestedFieldValue(log.reps, prefill?.reps);
  const weight = createExerciseNumberField(exercise, "weight_lbs", weightLabel(sideTitle, confirmedBasis), {
    title: weightPerSide
      ? "Weight on each side, such as one dumbbell of a pair, not both sides combined."
      : "Total weight used per rep, including both sides or both dumbbells.",
    inputMode: "decimal",
    placeholder: unsplitTotal ? `${unsplitTotal} total` : "lb",
    ariaLabel: weightPerSide
      ? `Weight per side in pounds for ${selectedTitle}`
      : `Total weight used in pounds for ${selectedTitle}`,
    value: weightValue.value
  });
  const sets = createExerciseNumberField(exercise, "sets", mode === "strength" ? "sets" : "rounds", {
    ariaLabel: `${mode === "strength" ? "Sets" : "Rounds"} for ${selectedTitle}`,
    value: setsValue.value
  });
  const reps = createExerciseNumberField(exercise, "reps", repsLabel, {
    title: unilateral ? `Enter reps per ${unilateralSideUnit(sideTitle)}, not the combined total for both sides.` : "Reps per set.",
    ariaLabel: unilateral
      ? `Reps per ${unilateralSideUnit(sideTitle)} for ${selectedTitle}`
      : `Reps per set for ${selectedTitle}`,
    value: repsValue.value
  });
  if (unilateral) reps.label.classList.add("is-unilateral");
  weight.label.classList.add("field-weight");
  sets.label.classList.add("field-sets");
  reps.label.classList.add("field-reps");
  if (weightValue.suggested) weight.input.classList.add("is-prefill");
  if (repsValue.suggested) reps.input.classList.add("is-prefill");
  if (prescription) {
    sets.input.placeholder = prescription.sets;
    if (!prescription.unit) reps.input.placeholder = prescription.reps;
  } else if (repRange) {
    reps.input.placeholder = repRange.min === repRange.max ? String(repRange.min) : `${repRange.min}-${repRange.max}`;
  }

  const { label: timeLabel, input: timeInput } = createExerciseNumberField(exercise, "duration_value", "time", {
    inputMode: "decimal",
    ariaLabel: `Time for ${selectedTitle}`
  });
  timeLabel.className = "duration-field";
  const timeUnit = document.createElement("select");
  timeUnit.name = "duration_unit";
  timeUnit.setAttribute("aria-label", `Time unit for ${selectedTitle}`);
  ["min", "sec"].forEach((unit) => {
    const option = document.createElement("option");
    option.value = unit;
    option.textContent = unit;
    timeUnit.append(option);
  });
  const savedSeconds = Number(log.duration_seconds || 0);
  const savedDuration = durationFieldsFromSeconds(savedSeconds);
  let timeSuggested = false;
  if (savedDuration) {
    timeInput.value = savedDuration.value;
    timeUnit.value = savedDuration.unit;
  } else if (suggestedDuration) {
    timeInput.value = suggestedDuration.value;
    timeUnit.value = suggestedDuration.unit;
    timeSuggested = true;
    timeInput.classList.add("is-prefill");
  } else {
    timeUnit.value = /\b(sec|second|seconds)\b/i.test(prescriptionTitle) ? "sec" : "min";
    const suggested = prescriptionTitle.match(/(\d+(?:\.\d+)?)\s*(?:min|minute|sec|second)/i);
    if (suggested) timeInput.placeholder = suggested[1];
  }
  if (setsValue.suggested) sets.input.classList.add("is-prefill");
  if (!exercise.compact) {
    const timeWrap = document.createElement("span");
    timeWrap.className = "duration-inputs";
    timeWrap.append(timeInput, timeUnit);
    timeLabel.append(timeWrap);
  } else if (unilateral) {
    const side = unilateralSideUnit(sideTitle);
    const updateTimeLabel = () => {
      timeLabel.firstChild.textContent = `${timeUnit.value} / ${side}`;
      const unit = timeUnit.value === "sec" ? "seconds" : "minutes";
      timeInput.setAttribute("aria-label", `Time per ${side} in ${unit} for ${selectedTitle}`);
    };
    updateTimeLabel();
    timeUnit.addEventListener("change", updateTimeLabel);
  }

  const suggestionState = {
    pending: Boolean(weightValue.suggested || setsValue.suggested || repsValue.suggested || timeSuggested),
    fromHistory: Boolean(prefill)
  };
  const suggestionComplete = mode === "timed"
    ? fieldIsFilled(timeInput.value) && fieldIsFilled(sets.input.value)
    : mode === "loaded-timed"
      ? fieldIsFilled(timeInput.value) && fieldIsFilled(weight.input.value) && fieldIsFilled(sets.input.value)
      : true;

  const total = document.createElement("span");
  total.className = "exercise-total";
  total.title = exerciseVolumeFormulaText(sideTitle, confirmedBasis);
  if (suggestionState.pending) total.classList.add("is-prefill");

  const last = document.createElement("span");
  last.className = "exercise-last";

  const useButton = document.createElement("button");
  useButton.type = "button";
  useButton.className = "suggestion-use";
  useButton.textContent = "Use";
  useButton.setAttribute("aria-label", mode === "timed"
    ? "Log the suggested time and rounds"
    : mode === "loaded-timed"
      ? "Log the suggested time, weight, and rounds"
      : "Log the suggested weight, sets, and reps");
  useButton.hidden = !suggestionState.pending || !suggestionComplete;

  const status = document.createElement("span");
  status.setAttribute("role", "status");
  setAutosaveStatus(status, "Autosaves");

  // The number on screen uses this card's label. Right after a swap the title
  // can already be a movement that is weighed the other way.
  function weightPayload(title) {
    const entered = weight.input.value;
    if (entered !== String(weightValue.value) || weight.input.dataset.userEdited === "true") weightRetyped = true;
    if (weightReview && !weightRetyped) {
      return { weight_lbs: String(log.weight_lbs), weight_basis: "total", weight_review: weightReview };
    }
    const basis = confirmedWeightBasis(log, { title })
      || weightBasisForTitle(sidednessTitle({ prescriptionTitle, selectedTitle: title }));
    const number = Number(entered);
    if (basis === cardBasis || !fieldIsFilled(entered) || !Number.isFinite(number)) {
      return { weight_lbs: entered, weight_basis: basis };
    }
    return { weight_lbs: String(basis === "total" ? number * 2 : number / 2), weight_basis: basis };
  }

  function payload() {
    const timeValue = timeInput.value === "" ? "" :
      String(Math.round(Number(timeInput.value) * (timeUnit.value === "min" ? 60 : 1)));
    const title = swap.value || selectedTitle;
    return {
      exercise_id: exercise.exercise_id,
      title,
      ...weightPayload(title),
      sets: sets.input.value,
      reps: reps.input.value,
      duration_seconds: timeValue
    };
  }

  function updateTotal() {
    const current = payload();
    const value = exerciseLogVolume(current);
    const time = formatDuration(current.duration_seconds);
    total.textContent = value ? `${value.toLocaleString()} lb` : time || "";
    total.classList.toggle("is-prefill", suggestionState.pending && Boolean(value || time));
    if (suggestionState.pending) {
      last.textContent = suggestionState.fromHistory
        ? "Last time · not logged yet"
        : lastExerciseLogText(
          lastExerciseLogFor(activity, { ...exercise, title: current.title }),
          sidednessTitle({
            prescriptionTitle,
            selectedTitle: current.title || selectedTitle
          }),
          exercise.compact
        );
      return;
    }
    last.textContent = lastExerciseLogText(
      lastExerciseLogFor(activity, { ...exercise, title: current.title }),
      sidednessTitle({
        prescriptionTitle,
        selectedTitle: current.title || selectedTitle
      }),
      exercise.compact
    );
  }

  function markSuggestionAccepted() {
    if (!suggestionState.pending) return;
    suggestionState.pending = false;
    [weight.input, sets.input, reps.input, timeInput].forEach((input) => input.classList.remove("is-prefill"));
    useButton.hidden = true;
    updateTotal();
  }

  const fields = document.createElement("div");
  fields.className = "exercise-fields";
  const duration = exercise.compact ? [timeLabel, timeUnit] : [timeLabel];
  const fieldsByMode = {
    strength: [weight.label, sets.label, reps.label],
    timed: [...duration, sets.label],
    "loaded-timed": [...duration, weight.label, sets.label]
  };
  fields.append(...(fieldsByMode[mode] || []));
  const meta = document.createElement("div");
  meta.className = "exercise-log-meta";
  const elements = [fields, meta];
  if (exercise.compact) {
    elements.unshift(...compactExerciseHeading(swap, exercise.title));
    fields.append(useButton);
    meta.append(last, total, status);
  } else {
    const swapLabel = document.createElement("label");
    swapLabel.className = "exercise-swap-label";
    swapLabel.append("exercise", swap);
    fields.prepend(swapLabel);
    meta.append(total, last, useButton, status);
  }

  return {
    elements,
    inputs: [swap, weight.input, sets.input, reps.input, timeInput, timeUnit],
    swap,
    payload,
    readPayload: payload,
    status,
    updateTotal,
    suggestionState,
    useButton,
    markSuggestionAccepted,
    cue: guidance.cue || null
  };
}

function fieldIsFilled(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function exerciseLogFieldsComplete(payload, mode = "strength", options = {}) {
  if (mode === "timed") {
    return fieldIsFilled(payload?.duration_seconds) && fieldIsFilled(payload?.sets);
  }
  if (mode === "loaded-timed") {
    return fieldIsFilled(payload?.duration_seconds) && fieldIsFilled(payload?.weight_lbs) && fieldIsFilled(payload?.sets);
  }
  const weightReady = fieldIsFilled(payload?.weight_lbs) || Boolean(options.bodyweight);
  return weightReady && fieldIsFilled(payload?.sets) && fieldIsFilled(payload?.reps);
}

function exerciseRowIsBodyweight(activity, exercise, title) {
  const previous = lastExerciseLogFor(activity, { ...exercise, title: title || exercise.title });
  return strengthWeightOptional(title || exercise.title, previous?.log || previous);
}

function exerciseUncheckedKey(activityId, exerciseId) {
  return `${EXERCISE_UNCHECKED_PREFIX}${activityId}:${exerciseId}`;
}

function readExerciseUnchecked(activityId, exerciseId) {
  try {
    return window.localStorage.getItem(exerciseUncheckedKey(activityId, exerciseId)) === "true";
  } catch {
    return false;
  }
}

function writeExerciseUnchecked(activityId, exerciseId, unchecked) {
  try {
    if (unchecked) window.localStorage.setItem(exerciseUncheckedKey(activityId, exerciseId), "true");
    else window.localStorage.removeItem(exerciseUncheckedKey(activityId, exerciseId));
  } catch {
    // Manual uncheck memory is a convenience; completion still saves without it.
  }
}

function setExerciseCheckboxes(activityId, exerciseId, checked) {
  [...document.querySelectorAll("[data-activity-id]")].forEach((card) => {
    if (card.dataset.activityId !== activityId) return;
    [...card.querySelectorAll("[data-exercise-id]")].forEach((row) => {
      if (row.dataset.exerciseId !== exerciseId) return;
      const checkbox = row.querySelector("input[data-subtask-id]");
      if (checkbox) checkbox.checked = checked;
    });
  });
}

function exerciseLogModeForRow(row, exercise) {
  const title = row.querySelector("select[name='title']")?.value || exercise.title;
  return exerciseLogMode(title, exercise.logMode);
}

function attachExerciseLogAutosave(row, activity, exercise, controls, savedLog = {}) {
  let timer = null;
  let requestsInFlight = 0;
  const draftOwner = nextExerciseDraftOwner();
  const draft = readExerciseDraft(activity.activity_id, exercise.exercise_id);
  const hasSavedLog = Object.keys(savedLog || {}).length > 0;
  const suggestionState = controls.suggestionState || { pending: false };
  const readVisiblePayload = controls.readPayload || controls.payload;
  // Suggested numbers stay on screen but are not part of the saved payload
  // until the athlete edits a field or taps Use.
  controls.payload = () => {
    const visible = readVisiblePayload();
    if (!suggestionState.pending) return visible;
    return { ...visible, weight_lbs: "", sets: "", reps: "", duration_seconds: "" };
  };
  // A newly rendered empty row has a title even when the user has not entered
  // anything. Use that pristine payload as the baseline so visibility/pagehide
  // flushing does not manufacture a blank exercise log. Preserve draft recovery
  // and real saved-log comparisons.
  let lastSaved = exerciseLogSignature(!hasSavedLog && !draft ? controls.payload() : savedLog);
  // Counts successful saves from this card only. A failed request may see a
  // saved log equal to lastSaved because another card wrote this card's older
  // value; that match is not a save this card made after the request started.
  let ownSaveCount = 0;
  // Snapshot the saved log when the user edits, not when the request returns.
  // A failed save may find the shared draft gone because a newer save cleared
  // it. That empty slot is not a reason to write the older value back.
  // baselinePayloadSignature is the field value that snapshot belongs to. A
  // later change of that same value is the field committing, not a new edit.
  let savedSignatureAtEdit = savedExerciseLogSignature(activity.activity_id, exercise.exercise_id);
  let baselinePayloadSignature = exerciseLogSignature(controls.payload());

  function noteEditBaseline() {
    savedSignatureAtEdit = savedExerciseLogSignature(activity.activity_id, exercise.exercise_id);
    baselinePayloadSignature = exerciseLogSignature(controls.payload());
  }

  async function completeRowSubtask() {
    const checkbox = row.querySelector('input[type="checkbox"][data-subtask-id]');
    if (!checkbox || checkbox.checked) return;
    if (readExerciseUnchecked(activity.activity_id, exercise.exercise_id)) return;
    writeExerciseUnchecked(activity.activity_id, exercise.exercise_id, false);
    checkbox.checked = true;
    setExerciseCheckboxes(activity.activity_id, exercise.exercise_id, true);
    const saved = await persistExerciseAutoComplete(activity.activity_id, exercise.exercise_id);
    if (saved === false) {
      checkbox.checked = false;
      setExerciseCheckboxes(activity.activity_id, exercise.exercise_id, false);
    }
  }

  function fillBodyweightZero(visible) {
    const weightInput = row.querySelector("input[name='weight_lbs']");
    if (!weightInput || fieldIsFilled(visible?.weight_lbs) || fieldIsFilled(weightInput.value)) return false;
    weightInput.value = "0";
    weightInput.dataset.userEdited = "true";
    saveDraftAndUpdate();
    return true;
  }

  function maybeAutoComplete() {
    if (suggestionState.pending) return;
    if (readExerciseUnchecked(activity.activity_id, exercise.exercise_id)) return;
    const visible = readVisiblePayload();
    const mode = exerciseLogModeForRow(row, exercise);
    const bodyweight = mode === "strength" && exerciseRowIsBodyweight(activity, exercise, visible.title);
    if (!exerciseLogFieldsComplete(visible, mode, { bodyweight })) return;
    if (bodyweight && fillBodyweightZero(visible)) scheduleAutosave(0);
    void completeRowSubtask();
  }

  async function flushAutosave() {
    const payload = controls.payload();
    const signature = exerciseLogSignature(payload);
    if (signature === lastSaved) {
      // Editing away and back before the debounce fires leaves userEdited set
      // on a value that already saved, and stores that value as the shared
      // browser draft. Clear that mark when nothing is in flight. Clear the
      // draft only when this card wrote it, or it already matches the saved
      // log. Another card can be holding the same numbers as an unsaved edit.
      if (requestsInFlight === 0) {
        clearSavedExerciseEdits(controls.inputs, payload);
        const stored = readExerciseDraft(activity.activity_id, payload.exercise_id);
        if (shouldClearRevertedExerciseDraft(activity.activity_id, payload.exercise_id, stored, signature, draftOwner)) {
          clearExerciseDraft(activity.activity_id, payload.exercise_id);
        }
      }
      return;
    }
    requestsInFlight += 1;
    setAutosaveStatus(controls.status, "Saving...", "is-saving");
    // This card can have two saves in flight. Freeze the edit-time baseline
    // and this card's own success count so a later edit cannot move the check.
    const baselineAtRequest = savedSignatureAtEdit;
    const ownSavesAtRequest = ownSaveCount;
    try {
      await saveExerciseLog(activity.activity_id, payload, { silent: true, rerender: false });
      ownSaveCount += 1;
      lastSaved = signature;
      clearExerciseDraft(activity.activity_id, payload.exercise_id);
      clearSavedExerciseEdits(controls.inputs, payload);
      setAutosaveStatus(controls.status, "Saved", "is-saved");
      // Checking the box persists completion without rebuilding the card, so
      // the keyboard can stay open while the athlete is still entering sets.
      if (!dateRefreshInProgress) maybeAutoComplete();
    } catch (error) {
      setAutosaveStatus(controls.status, "Not saved", "is-error");
      // A concurrent flush can remove this draft while the request is in
      // flight. Put it back when the field still shows the failed value and
      // nobody has stored a newer draft. The saved log must still be the one
      // this request started from, or a value this card itself saved after
      // the request started. Another card can write this card's older value
      // back; that equal lastSaved is not this card's save, so it stays gone.
      const current = controls.payload();
      const savedSignature = savedExerciseLogSignature(activity.activity_id, current.exercise_id);
      const savedByThisCardSinceRequest = ownSaveCount > ownSavesAtRequest && savedSignature === lastSaved;
      if (exerciseLogSignature(current) === signature
          && (savedSignature === baselineAtRequest || savedByThisCardSinceRequest)
          && !readExerciseDraft(activity.activity_id, current.exercise_id)) {
        writeExerciseDraft(activity.activity_id, current, draftOwner);
      }
    } finally {
      requestsInFlight -= 1;
    }
  }

  function saveDraftAndUpdate() {
    noteEditBaseline();
    if (!suggestionState.pending) writeExerciseDraft(activity.activity_id, controls.payload(), draftOwner);
    preserveViewportDuring(() => controls.updateTotal());
  }

  function scheduleAutosave(delay = 650) {
    window.clearTimeout(timer);
    timer = window.setTimeout(flushAutosave, delay);
  }

  async function flushNow() {
    window.clearTimeout(timer);
    await flushAutosave();
  }

  activeAutosaveFlushers.add(flushNow);
  controls.inputs.forEach((input) => {
    input.addEventListener("input", () => {
      // The movement selector fires input before change. Accepting here would
      // keep the old exercise's suggestion and save it under the new name.
      if (input === controls.swap) return;
      writeExerciseUnchecked(activity.activity_id, exercise.exercise_id, false);
      autoCompleteFailed.delete(autoCompleteAttemptKey(activity.activity_id, exercise.exercise_id));
      preserveViewportDuring(() => {
        input.dataset.userEdited = "true";
        if (suggestionState.pending) controls.markSuggestionAccepted?.();
        saveDraftAndUpdate();
        scheduleAutosave();
      });
    });
    input.addEventListener("change", () => {
      if (input === controls.swap) return;
      // A suggestion is not an edit. Accepting it happens on input or Use.
      if (suggestionState.pending) return;
      input.dataset.userEdited = "true";
      // Typing already snapshotted this value. Change fires again when the
      // field commits, sometimes after another card has saved. Retaking the
      // baseline then would treat that newer save as the value's starting point.
      if (exerciseLogSignature(controls.payload()) !== baselinePayloadSignature) noteEditBaseline();
      scheduleAutosave(0);
    });
    input.addEventListener("blur", () => {
      if (input === controls.swap) return;
      scheduleAutosave(0);
    });
  });

  controls.useButton?.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!suggestionState.pending) return;
    const visible = readVisiblePayload();
    const mode = exerciseLogModeForRow(row, exercise);
    const bodyweight = mode === "strength" && exerciseRowIsBodyweight(activity, exercise, visible.title);
    // Last-session 0 lb used to render as a blank total-lb field. Accepting
    // Use should still log a real 0 so the row can auto-complete.
    if (bodyweight) {
      const weightInput = row.querySelector("input[name='weight_lbs']");
      if (weightInput && !fieldIsFilled(weightInput.value)) weightInput.value = "0";
    }
    controls.markSuggestionAccepted?.();
    writeExerciseUnchecked(activity.activity_id, exercise.exercise_id, false);
    autoCompleteFailed.delete(autoCompleteAttemptKey(activity.activity_id, exercise.exercise_id));
    controls.inputs.forEach((input) => {
      if (String(input.value) !== "") input.dataset.userEdited = "true";
    });
    saveDraftAndUpdate();
    await flushNow();
  });

  controls.swap.addEventListener("change", () => {
    // Swapping to an alternative movement can change which fields apply
    // (e.g. curl -> weighted carry), so rebuild this row's controls from the
    // draft before flushing — the flush clears the draft on success.
    // Suggested numbers are not part of that draft.
    if (suggestionState.pending) {
      controls.inputs.forEach((input) => {
        if (input.name === "weight_lbs" || input.name === "sets" || input.name === "reps" || input.name === "duration_value") input.value = "";
      });
      controls.markSuggestionAccepted?.();
    }
    saveDraftAndUpdate();
    window.setTimeout(async () => {
      activeAutosaveFlushers.delete(flushNow);
      const restoreFocus = document.activeElement === controls.swap;
      controls.elements.forEach((el) => el.remove());
      const rebuilt = appendExerciseLogControls(row, activity, exercise);
      if (restoreFocus) rebuilt.swap.focus({ preventScroll: true });
      await flushNow();
      rebuilt.status.textContent = controls.status.textContent;
      rebuilt.status.className = controls.status.className;
    }, 0);
  });

  // A swap rebuilds the controls on this same form. Only flush the current controls.
  row.onsubmit = async (event) => {
    event.preventDefault();
    await flushNow();
  };
}

function attachFeedbackAutosave(form, activity) {
  const button = form.querySelector("button");
  const status = document.createElement("span");
  setAutosaveStatus(status, "Autosaves");
  if (button) button.replaceWith(status);

  function payload() {
    const formData = new FormData(form);
    return Object.fromEntries(formData.entries());
  }

  let timer = null;
  let requestsInFlight = 0;
  let lastSaved = feedbackSignature(payload());

  async function flushAutosave() {
    const currentPayload = payload();
    const signature = feedbackSignature(currentPayload);
    if (signature === lastSaved) {
      // Editing away and back before the debounce fires leaves userEdited set
      // on a value that already saved. Clear it only when nothing is in flight,
      // so a date refresh does not copy it over a newer save from the other card.
      if (requestsInFlight === 0) clearSavedFeedbackEdits(form, currentPayload);
      return;
    }
    requestsInFlight += 1;
    setAutosaveStatus(status, "Saving...", "is-saving");
    try {
      await saveFeedback(activity.activity_id, currentPayload, { silent: true, rerender: false });
      lastSaved = signature;
      clearSavedFeedbackEdits(form, currentPayload);
      const fresh = activities().find(a => a.activity_id === activity.activity_id);
      if (fresh) renderCoachingDetails(fresh, form.closest("article"));
      setAutosaveStatus(status, "Saved", "is-saved");
    } catch {
      setAutosaveStatus(status, "Not saved", "is-error");
    } finally {
      requestsInFlight -= 1;
    }
  }

  function scheduleAutosave(delay = 650) {
    window.clearTimeout(timer);
    timer = window.setTimeout(flushAutosave, delay);
  }

  async function flushNow() {
    window.clearTimeout(timer);
    await flushAutosave();
  }

  activeAutosaveFlushers.add(flushNow);

  ["difficulty", "back_pain", "notes", "actual_duration_minutes", "timing_status"].forEach((field) => {
    const input = form.elements[field];
    if (!input) return;
    input.addEventListener("input", () => {
      input.dataset.userEdited = "true";
      scheduleAutosave();
    });
    input.addEventListener("change", () => {
      input.dataset.userEdited = "true";
      scheduleAutosave(0);
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await flushNow();
  });
}

function clearSavedFeedbackEdits(form, savedPayload) {
  for (const name of ["difficulty", "back_pain", "notes", "actual_duration_minutes", "timing_status"]) {
    const control = form.elements[name];
    if (!control || control.dataset.userEdited !== "true") continue;
    if (String(control.value) === String(savedPayload[name] ?? "")) delete control.dataset.userEdited;
  }
}

function clearSavedExerciseEdits(inputs, savedPayload) {
  const byName = new Map(inputs.map((input) => [input.name, input]));
  for (const name of ["title", "weight_lbs", "sets", "reps"]) {
    const control = byName.get(name);
    if (!control || control.dataset.userEdited !== "true") continue;
    if (String(control.value) === String(savedPayload[name] ?? "")) delete control.dataset.userEdited;
  }
  const value = byName.get("duration_value");
  const unit = byName.get("duration_unit");
  if (!value || !unit) return;
  if (durationSeconds(value.value, unit.value) === String(savedPayload.duration_seconds ?? "")) {
    delete value.dataset.userEdited;
    delete unit.dataset.userEdited;
  }
}

async function flushActiveAutosaves() {
  const flushers = [...activeAutosaveFlushers];
  if (!flushers.length) return;
  await Promise.allSettled(flushers.map((flush) => flush()));
}

function createProgressionBadge(cue) {
  const badge = document.createElement("span");
  badge.className = `progression-cue is-${cue.direction}`;
  badge.dataset.direction = cue.direction;
  badge.title = cue.reason;
  badge.setAttribute("aria-label", cue.reason);
  badge.textContent = cue.direction === "up" ? "↑" : cue.direction === "down" ? "↓" : "→";
  return badge;
}

function placeProgressionCue(row, cue) {
  const tools = row.querySelector(".exercise-tools");
  const host = tools || row.querySelector(".exercise-log-title");
  if (!host) return;
  host.querySelector(".progression-cue")?.remove();
  if (!cue) return;
  const badge = createProgressionBadge(cue);
  if (tools) tools.prepend(badge);
  else host.append(badge);
}

function fillMovementSheet(title, prescription) {
  const reference = movementReference(title);
  const guide = (globalThis.CoachLoopMovementGuides || {}).movementGuideFor
    ? CoachLoopMovementGuides.movementGuideFor(title, reference)
    : null;
  const body = elements.movementSheetBody;
  body.replaceChildren();
  const heading = document.createElement("h2");
  heading.id = "movement-sheet-title";
  heading.textContent = reference.title || title;
  body.append(heading);
  if (prescription && prescription !== heading.textContent) {
    const plan = document.createElement("p");
    plan.className = "movement-prescription";
    plan.textContent = `Planned: ${prescription}`;
    body.append(plan);
  }
  if (guide?.svg) {
    const visual = document.createElement("div");
    visual.className = "movement-guide";
    visual.innerHTML = guide.svg;
    body.append(visual);
  }
  const cues = document.createElement("ul");
  cues.className = "movement-guide-cues";
  (guide?.cues || []).slice(0, 3).forEach((cue) => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.className = "movement-guide-cue-label";
    label.textContent = cue.label;
    const text = document.createElement("span");
    text.textContent = cue.text;
    item.append(label, text);
    cues.append(item);
  });
  if (cues.children.length) body.append(cues);
  const href = reference.videoId || reference.videoUrl
    ? (reference.videoUrl || `https://www.youtube.com/watch?v=${reference.videoId}`)
    : youtubeSearchUrl(reference.title || title);
  const link = document.createElement("a");
  link.className = "movement-guide-demo";
  link.href = href;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = "Watch a demo";
  body.append(link);
}

function showMovementSheet() {
  const dialog = elements.movementSheet;
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
    return;
  }
  dialog.setAttribute("open", "");
}

function closeMovementSheet() {
  const dialog = elements.movementSheet;
  if (typeof dialog.close === "function" && dialog.open) {
    dialog.close();
    return;
  }
  dialog.removeAttribute("open");
  dialog.dispatchEvent(new Event("close"));
}

function openMovementSheet(title, opener, prescription) {
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  fillMovementSheet(title, prescription);
  showMovementSheet();
  const restore = () => {
    restoreScrollPosition(scrollX, scrollY);
    if (opener instanceof HTMLElement && opener.isConnected) {
      try {
        opener.focus({ preventScroll: true });
      } catch {
        opener.focus();
      }
    }
  };
  elements.movementSheet.addEventListener("close", restore, { once: true });
}

function openLibraryForExercise(title) {
  const key = normalizedExerciseKey(title);
  const tab = elements.tabButtons.find((button) => button.dataset.view === "library-view");
  if (tab) tab.click();
  window.setTimeout(() => {
    const card = document.querySelector(`.movement-card[data-movement-key="${CSS.escape(key)}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: "instant", block: "center" });
    card.classList.add("is-highlighted");
    window.setTimeout(() => card.classList.remove("is-highlighted"), 2600);
  }, 30);
}

function createLibraryJumpButton(title, prescription) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lib-link";
  button.title = prescription ? "Movement guide and full prescription" : "Movement guide";
  button.setAttribute("aria-label", `${button.title} for ${title}`);
  button.textContent = "?";
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openMovementSheet(title, button, prescription);
  });
  return button;
}

function exerciseRows(activity) {
  const subtasks = activity.subtasks || [];
  if (subtasks.length) {
    return subtasks
      .filter((subtask) => !subtaskIsNote(subtask))
      .map((subtask) => ({
        exercise_id: subtask.subtask_id,
        title: subtask.title,
        logMode: subtask.log_mode
      }));
  }
  return [{
    exercise_id: "activity",
    title: activity.title,
    logMode: sessionLogMode(activity.title)
  }];
}

function renderExerciseLogs(activity, container, compact) {
  if (!activityUsesExerciseVolume(activity)) {
    container.innerHTML = "";
    return;
  }
  container.innerHTML = "";
  const hint = document.createElement("p");
  hint.className = "exercise-log-hint";
  hint.textContent = "For sided exercises, enter weight and reps per side. For everything else, enter total weight per rep.";
  container.append(hint);
  exerciseRows(activity).forEach((exercise) => {
    const row = document.createElement("form");
    row.className = "exercise-log-row";
    row.dataset.exerciseId = exercise.exercise_id;

    if (!compact) {
      const title = document.createElement("div");
      title.className = "exercise-log-title";
      const titleText = document.createElement("span");
      titleText.textContent = exercise.title;
      title.append(titleText, createLibraryJumpButton(exercise.title));
      row.append(title);
    }
    appendExerciseLogControls(row, activity, { ...exercise, compact });
    container.append(row);
  });
}

function appendExerciseLogControls(row, activity, exercise) {
  const savedLog = activity.exercise_logs?.[exercise.exercise_id] || {};
  const draft = upgradeExerciseDraft(activity.activity_id, exercise, savedLog);
  const log = {
    ...savedLog,
    // A draft carries its own weight_review while its weight is still a flagged
    // total. Without one, somebody has typed a weight.
    ...(draft ? { weight_review: undefined } : {}),
    ...exerciseDraftFields(draft),
    confirmed_weight_basis: confirmedWeightBasis(savedLog, draft || savedLog)
  };
  const guidance = guidanceForExercise(activity, exercise, savedLog, draft);
  const controls = createExerciseLogControls(activity, exercise, log, guidance);
  attachExerciseLogAutosave(row, activity, exercise, controls, savedLog);
  row.append(...controls.elements);
  placeProgressionCue(row, controls.cue);
  controls.updateTotal();
  if (draft) setAutosaveStatus(controls.status, "Draft", "is-saving");
  const checkbox = row.querySelector('input[type="checkbox"][data-subtask-id]');
  if (!checkbox) return controls;
  checkbox.setAttribute("aria-label", `Complete ${controls.swap.value}`);
  const savedMode = exerciseLogMode(exercise.title, exercise.logMode);
  const savedTitle = savedLog.title || exercise.title;
  const savedBodyweight = savedMode === "strength" && exerciseRowIsBodyweight(activity, exercise, savedTitle);
  if (activity.date === todayKey()
      && !controls.suggestionState?.pending
      && exerciseLogFieldsComplete(savedLog, savedMode, { bodyweight: savedBodyweight })) {
    const attemptKey = autoCompleteAttemptKey(activity.activity_id, exercise.exercise_id);
    if (!checkbox.checked
        && !readExerciseUnchecked(activity.activity_id, exercise.exercise_id)
        && !dateRefreshInProgress
        && !autoCompleteFailed.has(attemptKey)
        && !autoCompleteInFlight.has(attemptKey)) {
      writeExerciseUnchecked(activity.activity_id, exercise.exercise_id, false);
      checkbox.checked = true;
      setExerciseCheckboxes(activity.activity_id, exercise.exercise_id, true);
      void persistExerciseAutoComplete(activity.activity_id, exercise.exercise_id).then((saved) => {
        if (saved === false) {
          checkbox.checked = false;
          setExerciseCheckboxes(activity.activity_id, exercise.exercise_id, false);
        }
      });
    }
  }
  return controls;
}

function actualLabel(actual) {
  const pieces = [
    actual.name || actual.type || "Workout",
    actual.distance_miles ? `${compactNumber(actual.distance_miles, 2)} mi` : null,
    actual.duration_minutes ? `${compactNumber(actual.duration_minutes, 1)} min` : null,
    actual.average_heart_rate ? `HR ${compactNumber(actual.average_heart_rate, 0)}` : null
  ].filter(Boolean);
  return pieces.join(" · ");
}

function renderActivityActuals(activity) {
  const block = document.createElement("div");
  block.className = "activity-actuals";
  const actuals = activity.actuals || [];
  const candidates = activity.actual_match_candidates || [];
  const defaultedMultiple = actuals.some((actual) => actual.natural_match_multiple && !actual.linked);
  const manualCompleteWithUnlinkedActuals = !actuals.length && candidates.length && activity.completion?.completed;

  if (actuals.length) {
    if (defaultedMultiple) {
      const warning = document.createElement("div");
      warning.className = "match-warning";
      warning.textContent = "Multiple possible matches today. This was linked to the first scheduled compatible workout; double-check it.";
      block.append(warning);
    }
    const list = document.createElement("div");
    list.className = "activity-actual-list";
    actuals.forEach((actual) => {
      const details = document.createElement("details");
      details.className = "actual-details";
      details.open = false;
      const summary = document.createElement("summary");
      summary.textContent = `Completed with ${actualLabel(actual)}`;
      details.append(summary, renderActualCard(actual, { compact: true }));
      list.append(details);
    });
    block.append(list);
  }

  if (manualCompleteWithUnlinkedActuals) {
    const warning = document.createElement("div");
    warning.className = "match-warning";
    warning.textContent = "Marked complete manually, but same-day actuals are available. Verify this is the right workout or link the matching actual.";
    block.append(warning);
  }

  if (candidates.length) {
    const form = document.createElement("form");
    form.className = "actual-link-form";
    const label = document.createElement("label");
    label.textContent = "Match actual";
    const select = document.createElement("select");
    select.name = "actual_id";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = actuals.length ? "Automatic match" : "Pick same-day actual";
    select.append(blank);
    candidates.forEach((actual) => {
      const option = document.createElement("option");
      option.value = actual.actual_id;
      const matchType = actual.linked
        ? "Linked"
        : actual.natural_match_multiple
          ? "Auto, check"
          : actual.natural_match
            ? "Auto"
            : "Other";
      option.textContent = `${matchType} · ${actualLabel(actual)}`;
      option.selected = actual.linked;
      select.append(option);
    });
    label.append(select);
    select.addEventListener("change", () => {
      select.dataset.userEdited = "true";
    });
    const button = document.createElement("button");
    button.className = "ghost-button";
    button.type = "submit";
    button.textContent = "Link";
    form.append(label, button);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const chosen = select.value;
      try {
        const linked = await linkActivityActual(activity.activity_id, chosen);
        if (linked && select.isConnected && select.value === chosen) delete select.dataset.userEdited;
      } catch {
        // The choice did not save. Leave userEdited so a date refresh keeps it.
      }
    });
    block.append(form);
  }

  return block.children.length ? block : null;
}

function roundStructureSummary(activity) {
  const blocks = activity.blocks || [];
  if (blocks.length === 1) {
    const rest = activity.subtasks?.find((subtask) => subtask.subtask_id === blocks[0].active_rest_subtask_id);
    const restName = rest ? baseExerciseTitle(rest.title) : "";
    return `${blocks[0].rounds} rounds · alternate sets${restName ? ` · ${restName} between` : ""}`;
  }
  if (blocks.length > 1) return `${blocks.length} alternating blocks`;
  return "Session notes";
}

function renderCoachingDetails(activity, node) {
  node.querySelector(".coaching-details")?.remove();
  node.querySelector(".round-structure")?.remove();
  const anchor = node.querySelector(".activity-main");
  const warnings = activity.preference_issues || [];
  if (warnings.length) {
    const panel = document.createElement("div");
    panel.className = "coaching-details";
    warnings.forEach((issue) => {
      const line = document.createElement("p");
      line.className = "coaching-warning";
      line.textContent = `Preference needs review: ${issue}`;
      panel.append(line);
    });
    anchor.after(panel);
  }

  const blocks = activity.blocks || [];
  const timing = activity.timing;
  const suggestion = state.data?.coaching_brief?.duration_suggestions?.find((item) => item.activity_id === activity.activity_id);
  const exceptions = (activity.preference_applications || []).filter((entry) => entry.exception_reason);
  const hasNotes = blocks.length || exceptions.length || timing?.actual_minutes || suggestion?.sample_count >= 3;
  if (!hasNotes) return;

  const details = document.createElement("details");
  details.className = "round-structure";
  const summary = document.createElement("summary");
  summary.textContent = roundStructureSummary(activity);
  details.append(summary);
  const addLine = (text) => {
    const line = document.createElement("p");
    line.textContent = text;
    details.append(line);
  };
  for (const block of blocks) {
    const primary = baseExerciseTitle(activity.subtasks?.find((subtask) => subtask.subtask_id === block.primary_subtask_id)?.title);
    const rest = baseExerciseTitle(activity.subtasks?.find((subtask) => subtask.subtask_id === block.active_rest_subtask_id)?.title);
    addLine(`${block.rounds} rounds · ${primary || "work"} alternating with ${rest || "active rest"}`);
    const bouts = block.active_rest_between_rounds_only ? Math.max(block.rounds - 1, 0) : block.rounds;
    addLine(`${bouts} between-set rests${block.additional_rest_seconds ? ` · ${block.additional_rest_seconds}s extra` : ""}`);
  }
  exceptions.forEach((entry) => addLine(`Preference exception: ${entry.exception_reason}`));
  if (timing?.actual_minutes) {
    addLine(`${timing.estimated_minutes ? `Estimated ${timing.estimated_minutes} / actual` : "Actual"} ${timing.actual_minutes} min${timing.error_minutes !== null ? ` · estimate ${Math.abs(timing.error_minutes)} min ${timing.error_minutes >= 0 ? "over" : "under"}` : ""}`);
  }
  if (suggestion?.sample_count >= 3) {
    addLine(`Personal timing: about ${suggestion.estimated_minutes} min (${suggestion.range_minutes.join("–")} min across ${suggestion.sample_count} comparable sessions).`);
  }
  (node.querySelector(".coaching-details") || anchor).after(details);
}

function renderActivity(activity, options = {}) {
  const node = elements.activityTemplate.content.firstElementChild.cloneNode(true);
  const activityMain = node.querySelector(".activity-main");
  const checkButton = node.querySelector(".check-button");
  const title = node.querySelector("h3");
  const description = node.querySelector(".activity-summary");
  const coachNotes = node.querySelector(".coach-notes");
  const meta = node.querySelector(".activity-meta");
  const equipmentTags = node.querySelector(".equipment-tags");
  const subtaskList = node.querySelector(".subtask-list");
  const exerciseLogList = node.querySelector(".exercise-log-list");
  const form = node.querySelector(".feedback-grid");
  const completed = Boolean(activity.completion?.completed);

  node.classList.toggle("is-done", completed);
  node.dataset.activityId = activity.activity_id;
  checkButton.setAttribute("aria-label", `${completed ? "Mark incomplete" : "Mark complete"}: ${activity.title}`);
  checkButton.setAttribute("aria-pressed", String(completed));
  const loggedDate = activity.completion?.logged_date;
  const loggedText = loggedDate && loggedDate !== activity.date ? ` · logged ${formatDate(loggedDate)}` : "";
  const planningText = activity.excused_by_planning_period ? " · planned deload" : "";
  meta.textContent = `${formatDate(activity.date)} · ${activity.type} · ${activity.required_or_optional}${planningText}${loggedText}`;
  title.textContent = activity.title;
  const cardText = activityCardText(activity);
  description.textContent = cardText.summary;
  description.hidden = !cardText.summary;
  if (cardText.notes.length) {
    coachNotes.querySelector(".coach-notes-body").textContent = cardText.notes.join(" · ");
  } else {
    coachNotes.remove();
  }
  if (options.hideEquipment) {
    equipmentTags.remove();
  } else {
    equipmentTags.innerHTML = "";
    (activity.equipment || []).forEach((item) => {
      const tag = document.createElement("span");
      tag.textContent = item;
      equipmentTags.append(tag);
    });
    (activity.references || []).forEach((reference) => {
      const tag = document.createElement("span");
      tag.textContent = reference === "ref-atg-back-ability" ? "ATG Back Ability" : reference;
      equipmentTags.append(tag);
    });
  }

  subtaskList.innerHTML = "";
  const usesExerciseVolume = activityUsesExerciseVolume(activity);
  const hasLoggableSubtask = usesExerciseVolume && (activity.subtasks || []).some((subtask) =>
    !subtaskIsNote(subtask) && exerciseLogMode(subtask.title, subtask.log_mode) !== "check");
  if (hasLoggableSubtask) {
    const hint = document.createElement("p");
    hint.className = "exercise-log-hint";
    hint.textContent = "For sided exercises, enter weight and reps per side. For everything else, enter total weight per rep.";
    subtaskList.append(hint);
  }
  (activity.subtasks || []).forEach((subtask) => {
    if (subtaskIsNote(subtask)) {
      const note = document.createElement("p");
      note.className = "workout-note";
      note.textContent = subtask.title;
      subtaskList.append(note);
      return;
    }
    const mode = exerciseLogMode(subtask.title, subtask.log_mode);
    const loggable = usesExerciseVolume && mode !== "check";
    const row = loggable ? document.createElement("form") : document.createElement("label");
    row.className = loggable ? "subtask-row exercise-entry-row" : "subtask-row";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(activity.completion?.subtasks?.[subtask.subtask_id]);
    checkbox.dataset.subtaskId = subtask.subtask_id;
    if (loggable && options.compactExercises) {
      const check = document.createElement("label");
      check.className = "exercise-check";
      check.append(checkbox);
      row.append(check);
    } else {
      const span = document.createElement("span");
      span.className = "subtask-title";
      span.textContent = subtask.title;
      row.append(checkbox, span);
    }
    if (loggable) {
      row.dataset.exerciseId = subtask.subtask_id;
      if (!options.compactExercises) {
        const tools = document.createElement("div");
        tools.className = "exercise-tools";
        tools.append(createLibraryJumpButton(subtask.title));
        row.append(tools);
      }
      appendExerciseLogControls(row, activity, {
        compact: options.compactExercises,
        exercise_id: subtask.subtask_id,
        title: subtask.title,
        logMode: subtask.log_mode,
        progression: subtask.progression
      });
    }
    subtaskList.append(row);
  });
  if (usesExerciseVolume && (activity.subtasks || []).length) {
    exerciseLogList.innerHTML = "";
  } else {
    renderExerciseLogs(activity, exerciseLogList, options.compactExercises);
  }
  renderCoachingDetails(activity, node);
  const actualsBlock = renderActivityActuals(activity);
  if (actualsBlock) activityMain.after(actualsBlock);

  if (options.collapsible) {
    node.classList.add("is-collapsible");
    const override = weekCardExpanded.get(activity.activity_id);
    const expanded = override !== undefined ? override : activity.date === todayKey();
    node.classList.toggle("is-collapsed", !expanded);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "collapse-toggle";
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute("aria-label", `Toggle details: ${activity.title}`);
    toggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>`;
    toggle.addEventListener("click", () => {
      const nowExpanded = node.classList.contains("is-collapsed");
      node.classList.toggle("is-collapsed", !nowExpanded);
      toggle.setAttribute("aria-expanded", String(nowExpanded));
      weekCardExpanded.set(activity.activity_id, nowExpanded);
    });
    activityMain.append(toggle);

    const countableSubtasks = (activity.subtasks || []).filter((subtask) => !subtaskIsNote(subtask));
    if (countableSubtasks.length) {
      const done = countableSubtasks.filter((subtask) => activity.completion?.subtasks?.[subtask.subtask_id]).length;
      const summary = document.createElement("div");
      summary.className = "collapse-summary";
      summary.textContent = `${done}/${countableSubtasks.length} exercises done`;
      node.querySelector(".activity-copy").append(summary);
    }
  }

  const feedback = activity.feedback || {};
  ["difficulty", "back_pain", "notes", "actual_duration_minutes", "timing_status"].forEach((field) => {
    const input = form.elements[field];
    if (input) input.value = field === "difficulty" ? (feedback.difficulty ?? feedback.rpe ?? "") : (feedback[field] ?? "");
  });
  attachFeedbackAutosave(form, activity);

  checkButton.addEventListener("click", async () => {
    await flushActiveAutosaves();
    await updateActivity(activity.activity_id, {
      completed: !completed,
      logged_date: !completed ? options.loggedDate : null
    });
  });

  subtaskList.addEventListener("change", async (event) => {
    const checkbox = event.target.closest("[data-subtask-id]");
    if (!checkbox) return;
    checkbox.dataset.userEdited = "true";
    writeExerciseUnchecked(activity.activity_id, checkbox.dataset.subtaskId, !checkbox.checked);
    await flushActiveAutosaves();
    const submitted = checkbox.checked;
    await updateActivity(activity.activity_id, {
      subtask_id: checkbox.dataset.subtaskId,
      completed: submitted
    });
    if (!checkbox.isConnected || checkbox.checked !== submitted) return;
    const fresh = activities().find((item) => item.activity_id === activity.activity_id);
    const saved = Boolean(fresh?.completion?.subtasks?.[checkbox.dataset.subtaskId]);
    if (checkbox.checked === saved) delete checkbox.dataset.userEdited;
  });

  return node;
}

function todaysView(key = todayKey()) {
  return selectTodaysView({ activities: activities(), todayKey: key, overrideActivityId: state.todayOverrideActivityId });
}

function todaysList() {
  return todaysView().activities;
}

let lastRenderedTodayDateKey = null;

function renderToday() {
  const key = todayKey();
  const view = todaysView(key);
  const list = view.activities;
  lastRenderedTodayDateKey = key;

  elements.todayList.innerHTML = "";
  renderTodaySwitcher();
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = todayEmptyCopy(view.mode);
    elements.todayList.append(empty);
    elements.completeWorkout.hidden = true;
    return;
  }
  const notice = todayFallbackNotice({ mode: view.mode, activity: list[0], formatDate });
  if (notice) {
    const line = document.createElement("p");
    line.className = "today-fallback-notice";
    line.textContent = notice;
    elements.todayList.append(line);
  }
  list.forEach((activity) => elements.todayList.append(renderActivity(activity, {
    loggedDate: key, hideEquipment: true, compactExercises: true
  })));

  const allDone = list.every((activity) => activity.completion?.completed);
  elements.completeWorkout.hidden = false;
  elements.completeWorkout.disabled = allDone;
  elements.completeWorkout.classList.toggle("is-complete", allDone);
  elements.completeWorkout.textContent = allDone ? "Workout complete ✓" : "Complete workout";
}

function renderTodaySwitcher() {
  const key = todayKey();
  const switchableActivities = activities()
    .filter((activity) => !activity.completion?.completed && activity.date !== key)
    .sort(compareActivitiesByDateThenTitle);

  elements.todaySwitchSelect.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = switchableActivities.length ? "Pick a scheduled workout" : "No other scheduled workouts";
  elements.todaySwitchSelect.append(placeholder);

  switchableActivities.forEach((activity) => {
    const option = document.createElement("option");
    option.value = activity.activity_id;
    option.textContent = `${formatDate(activity.date)} · ${activity.title}`;
    option.selected = activity.activity_id === state.todayOverrideActivityId;
    elements.todaySwitchSelect.append(option);
  });

  elements.todaySwitchSelect.disabled = !switchableActivities.length;
}

function renderWeek() {
  const byDate = new Map();
  activities().forEach((activity) => {
    if (!byDate.has(activity.date)) byDate.set(activity.date, []);
    byDate.get(activity.date).push(activity);
  });

  elements.weekGrid.innerHTML = "";
  if (!byDate.size) {
    elements.weekGrid.innerHTML = `<div class="empty-state">No week plan loaded.</div>`;
    return;
  }

  [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([date, dateActivities]) => {
    const column = document.createElement("section");
    column.className = "day-column";
    const heading = document.createElement("h3");
    heading.textContent = formatDate(date, { weekday: "long" });
    if (date === todayKey()) {
      heading.classList.add("is-today");
      heading.textContent += " · today";
    }
    column.append(heading);
    dateActivities.forEach((activity) => column.append(renderActivity(activity, { collapsible: true })));
    elements.weekGrid.append(column);
  });
}

function renderLibrary() {
  const items = uniqueWorkoutLibraryItems();
  elements.libraryGrid.innerHTML = "";
  if (!items.length) {
    elements.libraryGrid.innerHTML = `<div class="empty-state">No workouts in the active plan yet. The back support reference above is always available.</div>`;
    return;
  }

  items.forEach((activity) => {
    const card = document.createElement("article");
    card.className = "library-card";

    const meta = document.createElement("div");
    meta.className = "activity-meta";
    meta.textContent = `${activity.type || "workout"} · ${activity.dates.map((date) => formatDate(date)).join(", ")}`;

    const title = document.createElement("h3");
    title.textContent = activity.title;

    const description = document.createElement("p");
    description.className = "library-description";
    description.textContent = workoutLibraryDescription(activity);

    const tags = document.createElement("div");
    tags.className = "equipment-tags";
    [...(activity.equipment || []), ...(activity.references || [])].forEach((item) => {
      const tag = document.createElement("span");
      tag.textContent = item === "ref-atg-back-ability" ? "ATG Back Ability" : item;
      tags.append(tag);
    });

    const movementList = document.createElement("div");
    movementList.className = "movement-list";
    const sourceMovements = activity.subtasks && activity.subtasks.length ? activity.subtasks : [{ title: activity.title }];
    sourceMovements.forEach((movement) => {
      const reference = movementReference(movement.title);
      const link = document.createElement("a");
      link.className = "movement-card";
      link.dataset.movementKey = normalizedExerciseKey(movement.title);
      link.href = reference.sourceUrl || reference.videoUrl || (reference.videoId
        ? `https://www.youtube.com/watch?v=${reference.videoId}`
        : youtubeSearchUrl(movement.title));
      link.target = "_blank";
      link.rel = "noreferrer";

      const visual = document.createElement("span");
      visual.className = "movement-visual";
      if (reference.videoId) {
        const image = document.createElement("img");
        image.alt = "";
        image.loading = "lazy";
        image.src = `https://img.youtube.com/vi/${reference.videoId}/hqdefault.jpg`;
        visual.append(image);
      } else {
        visual.textContent = reference.title.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
      }

      const copy = document.createElement("span");
      copy.className = "movement-copy";
      const movementTitle = document.createElement("strong");
      movementTitle.textContent = movement.title;
      const movementDescription = document.createElement("span");
      movementDescription.textContent = reference.description;
      copy.append(movementTitle, movementDescription);
      if (reference.instructions?.length) {
        const instructions = document.createElement("span");
        instructions.textContent = `How: ${reference.instructions.slice(0, 4).join(" → ")}`;
        copy.append(instructions);
      }
      if (reference.cues?.length) {
        const cues = document.createElement("span");
        cues.textContent = `Cues: ${reference.cues.slice(0, 3).join(" · ")}`;
        copy.append(cues);
      }
      if (reference.cautions?.length) {
        const cautions = document.createElement("span");
        cautions.textContent = `Watch for: ${reference.cautions.slice(0, 2).join(" · ")}`;
        copy.append(cautions);
      }
      if (reference.sourceUrl) {
        const source = document.createElement("span");
        source.textContent = `Source: ${[reference.sourcePublisher, reference.sourceTitle].filter(Boolean).join(" — ")}`;
        copy.append(source);
      }
      link.append(visual, copy);
      movementList.append(link);
    });

    card.append(meta, title, description);
    if (tags.children.length) card.append(tags);
    card.append(movementList);
    elements.libraryGrid.append(card);
  });
}

function renderGear() {
  const gear = state.data?.gear || [];
  elements.gearGrid.innerHTML = "";
  if (!gear.length) {
    elements.gearGrid.innerHTML = `<div class="empty-state">No gear recorded yet.</div>`;
    return;
  }

  gear
    .slice()
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .forEach((item) => {
      const card = document.createElement("article");
      card.className = "gear-card";
      const top = document.createElement("div");
      top.className = "gear-card-top";
      const copy = document.createElement("div");
      const meta = document.createElement("div");
      meta.className = "activity-meta";
      meta.textContent = `${item.category} · ${item.status}`;
      const title = document.createElement("h3");
      title.textContent = item.name;
      const button = document.createElement("button");
      button.className = "ghost-button";
      button.type = "button";
      button.dataset.copyGear = item.gear_id;
      button.textContent = "Edit JSON";
      copy.append(meta, title);
      top.append(copy, button);
      const notes = document.createElement("p");
      notes.textContent = item.notes || "No notes yet.";
      const capabilities = document.createElement("div");
      capabilities.className = "equipment-tags";
      (item.capabilities || []).forEach((capability) => {
        const tag = document.createElement("span");
        tag.textContent = capability;
        capabilities.append(tag);
      });
      card.append(top, notes, capabilities);
      elements.gearGrid.append(card);
    });
}

function appendMetricChip(container, text) {
  if (!text) return;
  const chip = document.createElement("span");
  chip.textContent = text;
  container.append(chip);
}

function svgPointPath(points, width, height, padding = 8) {
  if (!Array.isArray(points) || points.length < 2) return "";
  return points.map((point, index) => {
    const x = padding + Number(point.x) * (width - padding * 2);
    const y = padding + Number(point.y) * (height - padding * 2);
    return `${index ? "L" : "M"} ${compactNumber(x, 2)} ${compactNumber(y, 2)}`;
  }).join(" ");
}

function renderHeartRateChart(series) {
  if (!Array.isArray(series) || series.length < 2) return null;
  const values = series.map((point) => Number(point.avg_bpm)).filter(Number.isFinite);
  if (values.length < 2) return null;
  const width = 420;
  const height = 120;
  const padding = 12;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const lastOffset = Math.max(...series.map((point) => Number(point.offset_seconds || 0))) || 1;
  const path = series.map((point, index) => {
    const x = padding + (Number(point.offset_seconds || 0) / lastOffset) * (width - padding * 2);
    const y = height - padding - ((Number(point.avg_bpm) - min) / range) * (height - padding * 2);
    return `${index ? "L" : "M"} ${compactNumber(x, 2)} ${compactNumber(y, 2)}`;
  }).join(" ");

  const chart = document.createElement("div");
  chart.className = "actual-chart";
  chart.innerHTML = `
    <div class="actual-chart-label">
      <span>Heart rate</span>
      <span>${compactNumber(min, 0)}-${compactNumber(max, 0)} bpm</span>
    </div>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Heart rate over time">
      <path class="chart-grid" d="M ${padding} ${height - padding} H ${width - padding} M ${padding} ${padding} H ${width - padding}"></path>
      <path class="chart-line" d="${path}"></path>
    </svg>
  `;
  return chart;
}

function lonToTileX(lon, zoom) {
  return ((Number(lon) + 180) / 360) * (2 ** zoom);
}

function latToTileY(lat, zoom) {
  const rad = Number(lat) * Math.PI / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * (2 ** zoom);
}

function chooseMapZoom(routeMap, width, height) {
  const bounds = routeMap.bounds || {};
  for (let zoom = 17; zoom >= 3; zoom -= 1) {
    const xRange = Math.abs(lonToTileX(bounds.max_lon, zoom) - lonToTileX(bounds.min_lon, zoom)) * 256;
    const yRange = Math.abs(latToTileY(bounds.max_lat, zoom) - latToTileY(bounds.min_lat, zoom)) * 256;
    if (xRange <= width * 0.65 && yRange <= height * 0.65) return zoom;
  }
  return 3;
}

function routeProjectedBounds(routeMap, zoom) {
  const xs = [];
  const ys = [];
  (routeMap.points || []).forEach((point) => {
    const x = lonToTileX(point.lon, zoom);
    const y = latToTileY(point.lat, zoom);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      xs.push(x);
      ys.push(y);
    }
  });
  const bounds = routeMap.bounds || {};
  if (!xs.length) {
    xs.push(lonToTileX(bounds.min_lon, zoom), lonToTileX(bounds.max_lon, zoom));
    ys.push(latToTileY(bounds.min_lat, zoom), latToTileY(bounds.max_lat, zoom));
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys)
  };
}

function renderRouteMapPreview(routeMap) {
  if (!routeMap?.points || routeMap.points.length < 2 || !routeMap.bounds) return null;
  const width = 260;
  const height = 160;
  const zoom = chooseMapZoom(routeMap, width, height);
  const projected = routeProjectedBounds(routeMap, zoom);
  const centerX = (projected.minX + projected.maxX) / 2;
  const centerY = (projected.minY + projected.maxY) / 2;
  const tileMinX = Math.floor(centerX - width / 512) - 1;
  const tileMaxX = Math.floor(centerX + width / 512) + 1;
  const tileMinY = Math.floor(centerY - height / 512) - 1;
  const tileMaxY = Math.floor(centerY + height / 512) + 1;
  const tiles = [];
  const maxTile = 2 ** zoom;
  for (let x = tileMinX; x <= tileMaxX; x += 1) {
    for (let y = tileMinY; y <= tileMaxY; y += 1) {
      if (y < 0 || y >= maxTile) continue;
      const wrappedX = ((x % maxTile) + maxTile) % maxTile;
      tiles.push({ x, y, wrappedX });
    }
  }
  const path = routeMap.points.map((point, index) => {
    const x = (lonToTileX(point.lon, zoom) - centerX) * 256 + width / 2;
    const y = (latToTileY(point.lat, zoom) - centerY) * 256 + height / 2;
    return `${index ? "L" : "M"} ${compactNumber(x, 2)} ${compactNumber(y, 2)}`;
  }).join(" ");

  const preview = document.createElement("div");
  preview.className = "route-preview route-preview-map";
  const tileImages = tiles.map((tile) => {
    const x = (tile.x - centerX) * 256 + width / 2;
    const y = (tile.y - centerY) * 256 + height / 2;
    return `<image href="https://tile.openstreetmap.org/${zoom}/${tile.wrappedX}/${tile.y}.png" x="${compactNumber(x, 2)}" y="${compactNumber(y, 2)}" width="256" height="256" preserveAspectRatio="none"></image>`;
  }).join("");
  preview.innerHTML = `
    <div class="actual-chart-label">
      <span>Map</span>
      <span>${escapeHtml(routeMap.source_points || routeMap.points.length)} pts</span>
    </div>
    <div class="map-thumb" style="--map-width:${width}px;--map-height:${height}px">
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Run route on map">
        ${tileImages}
        <path class="route-line" d="${path}"></path>
      </svg>
      <span class="map-attribution">&copy; OSM</span>
    </div>
  `;
  return preview;
}

function renderRoutePreview(routeShape) {
  if (!routeShape?.points || routeShape.points.length < 2) return null;
  const width = 180;
  const height = 120;
  const path = svgPointPath(routeShape.points, width, height, 10);
  const preview = document.createElement("div");
  preview.className = "route-preview";
  preview.innerHTML = `
    <div class="actual-chart-label">
      <span>Route shape</span>
      <span>${escapeHtml(routeShape.source_points || routeShape.points.length)} pts</span>
    </div>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Simplified route shape">
      <path class="route-line" d="${path}"></path>
    </svg>
  `;
  return preview;
}

function renderActualCard(actual, options = {}) {
  const card = document.createElement("article");
  card.className = `actual-card${options.compact ? " actual-card-compact" : ""}`;

  const meta = document.createElement("div");
  meta.className = "activity-meta";
  meta.textContent = `${formatDate(actual.date)} · ${actual.type || "workout"}${actual.location ? ` · ${actual.location}` : ""}`;

  const title = document.createElement("h3");
  title.textContent = actual.name || "Workout";

  const chips = document.createElement("div");
  chips.className = "metric-chips";
  appendMetricChip(chips, actual.distance_miles ? `${compactNumber(actual.distance_miles, 2)} mi` : null);
  appendMetricChip(chips, actual.duration_minutes ? `${compactNumber(actual.duration_minutes, 1)} min` : null);
  appendMetricChip(chips, actual.average_heart_rate ? `avg HR ${compactNumber(actual.average_heart_rate, 1)}` : null);
  appendMetricChip(chips, actual.max_heart_rate ? `max HR ${compactNumber(actual.max_heart_rate, 0)}` : null);
  appendMetricChip(chips, actual.active_energy_kcal ? `${compactNumber(actual.active_energy_kcal, 0)} active kcal` : null);
  appendMetricChip(chips, actual.elevation_gain ? `elev ${compactQuantity(actual.elevation_gain)}` : null);
  appendMetricChip(chips, actual.temperature ? `temp ${compactQuantity(actual.temperature)}` : null);
  appendMetricChip(chips, actual.humidity ? `humidity ${compactQuantity(actual.humidity)}` : null);
  appendMetricChip(chips, actual.step_cadence ? `cadence ${compactQuantity(actual.step_cadence)}` : null);
  appendMetricChip(chips, actual.total_steps ? `${compactNumber(actual.total_steps, 0)} steps` : null);

  const trends = document.createElement("div");
  trends.className = "actual-trends";
  appendMetricChip(trends, actual.heart_rate_recovery?.drop_bpm !== undefined ? `HR recovery ${actual.heart_rate_recovery.drop_bpm} bpm / ${actual.heart_rate_recovery.duration_seconds}s` : null);
  appendMetricChip(trends, actual.heart_rate_drift?.drift_bpm !== undefined ? `HR drift ${actual.heart_rate_drift.drift_bpm} bpm (${actual.heart_rate_drift.drift_percent}%)` : null);
  appendMetricChip(trends, actual.pace_drift?.slowdown_percent !== undefined ? `pace drift ${actual.pace_drift.slowdown_percent}%` : null);

  const splits = document.createElement("p");
  splits.className = "actual-splits";
  if (Array.isArray(actual.splits) && actual.splits.length) {
    splits.textContent = `Splits: ${actual.splits.map((split) => `${split.split}: ${split.pace}`).join(", ")}`;
  }

  const visuals = document.createElement("div");
  visuals.className = "actual-visuals";
  const hrChart = renderHeartRateChart(actual.heart_rate_series);
  const routePreview = renderRouteMapPreview(actual.route_map) || renderRoutePreview(actual.route_shape);
  if (hrChart) visuals.append(hrChart);
  if (routePreview) visuals.append(routePreview);

  card.append(meta, title, chips);
  if (trends.children.length) card.append(trends);
  if (visuals.children.length) card.append(visuals);
  if (splits.textContent) card.append(splits);
  return card;
}

function renderActuals() {
  const actuals = state.data?.health?.actual_workouts || [];
  elements.actualsList.innerHTML = "";
  if (!actuals.length) {
    elements.actualsList.innerHTML = `<div class="empty-state">No imported workouts yet.</div>`;
    return;
  }

  actuals
    .slice()
    .sort((a, b) => String(b.start_date || b.date).localeCompare(String(a.start_date || a.date)))
    .forEach((actual) => {
      elements.actualsList.append(renderActualCard(actual));
    });
}

function runActuals() {
  return (state.data?.health?.actual_workouts || [])
    .filter((actual) => String(actual.type || actual.name || "").toLowerCase().includes("run"))
    .slice()
    .sort((a, b) => String(b.start_date || b.date).localeCompare(String(a.start_date || a.date)));
}

function weekKeyForDate(date) {
  const value = new Date(`${date}T12:00:00`);
  const day = value.getDay();
  value.setDate(value.getDate() - ((day + 6) % 7));
  return dateKeyFromDate(value);
}

function planningAdjustmentForWeek(weekStart, targetRuns) {
  const weekEnd = addDays(weekStart, 6);
  const periods = (state.data?.planning_periods || state.data?.goals?.planning_periods || [])
    .filter((period) => period.start_date <= weekEnd && period.end_date >= weekStart);
  let fullDeloadDays = 0;
  let reducedDays = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(weekStart, offset);
    if (periods.some((period) => period.training_load === "full_deload" && period.start_date <= date && period.end_date >= date)) {
      fullDeloadDays += 1;
    } else if (periods.some((period) => period.training_load === "reduced" && period.start_date <= date && period.end_date >= date)) {
      reducedDays += 1;
    }
  }
  const volumeFactor = Math.max(0, (7 - fullDeloadDays - (reducedDays * 0.5)) / 7);
  return {
    periods,
    fullDeloadDays,
    reducedDays,
    volumeFactor,
    targetRuns: periods.length ? Math.max(0, Math.round(targetRuns * volumeFactor)) : targetRuns,
    trainingLoad: fullDeloadDays ? "full_deload_overlap" : reducedDays ? "reduced" : "normal"
  };
}

function monthFromGoalText(text) {
  const months = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december"
  ];
  const lower = String(text || "").toLowerCase();
  const index = months.findIndex((month) => lower.includes(month));
  return index >= 0 ? index : null;
}

function raceTargetFromGoals(goals = {}) {
  const explicit = String(goals.race_date || goals.target_race_date || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(explicit)) {
    return { date: explicit, inferred: false, label: formatDate(explicit) };
  }

  const goalText = [goals.primary, ...(Array.isArray(goals.goals) ? goals.goals : [])].filter(Boolean).join(" ");
  const iso = goalText.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return { date: iso[1], inferred: true, label: formatDate(iso[1]) };

  const month = monthFromGoalText(goalText);
  if (month !== null) {
    const now = new Date(`${todayKey()}T12:00:00`);
    const year = month < now.getMonth() ? now.getFullYear() + 1 : now.getFullYear();
    const lastDay = new Date(year, month + 1, 0);
    const date = dateKeyFromDate(lastDay);
    return { date, inferred: true, label: `end of ${lastDay.toLocaleString(undefined, { month: "long" })}` };
  }

  const fallback = addDays(todayKey(), 16 * 7);
  return { date: fallback, inferred: true, label: formatDate(fallback) };
}

function roundDistance(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

function runDistancesForWeek(longRunDistance, runCount, raceWeek = false, targetDistance = 13.1) {
  const count = Math.max(1, Number(runCount || 3));
  if (raceWeek) {
    const tuneups = count <= 2 ? [3] : [3, 2];
    return [...tuneups.slice(0, Math.max(0, count - 1)), roundDistance(targetDistance)].slice(-count);
  }
  if (count === 1) return [roundDistance(longRunDistance)];
  const easy = Math.max(2, longRunDistance * 0.6);
  if (count === 2) return [roundDistance(easy), roundDistance(longRunDistance)];
  const quality = Math.max(2.5, longRunDistance * 0.72);
  const extras = Array.from({ length: Math.max(0, count - 3) }, () => Math.max(2.5, longRunDistance * 0.5));
  return [easy, quality, ...extras, longRunDistance].map(roundDistance);
}

function buildHalfMarathonRunPlan() {
  const saved = state.data?.run_plan;
  const weeks = (saved?.weeks || []).map((w, index) => ({
    weekStart: w.week_start, weekEnd: w.week_end, index, targetRuns: w.target_runs,
    distances: w.planned_distances_miles, longRun: w.target_long_run_miles,
    weeklyDistance: w.target_weekly_miles, weeksToRace: w.weeks_to_race,
    isRaceWeek: w.is_race_week, trainingLoad: w.training_load, status: w.status
  }));
  return { race: { ...(saved?.race || {}), label: saved?.race?.date ? formatDate(saved.race.date) : "Not set" },
    targetRuns: saved?.assumptions?.weekly_runs || 0,
    targetDistance: saved?.assumptions?.race_distance_miles || 13.1,
    assumptions: saved?.assumptions || {}, conflicts: saved?.conflicts || [],
    weeks, currentWeek: weeks[0] || null };
}

function runWeekSummary(runs, weekStart) {
  const end = new Date(`${weekStart}T12:00:00`);
  end.setDate(end.getDate() + 6);
  const weekEnd = dateKeyFromDate(end);
  const weekRuns = runs.filter((run) => run.date >= weekStart && run.date <= weekEnd);
  const distance = weekRuns.reduce((sum, run) => sum + Number(run.distance_miles || 0), 0);
  return { weekStart, weekEnd, runs: weekRuns, distance };
}

function runPlanStatus(runs) {
  const plan = buildHalfMarathonRunPlan(runs);
  const plannedRuns = plan.currentWeek ? Array.from({ length: plan.currentWeek.targetRuns }, (_, index) => index) : [];
  const weekStart = plan.currentWeek?.weekStart || weekKeyForDate(todayKey());
  const week = runWeekSummary(runs, weekStart);
  const targetRuns = plan.currentWeek?.targetRuns ?? Number(state.data?.goals?.run_frequency_per_week || 3);
  const completedThisWeek = week.runs.length;
  const plannedDistance = plan.currentWeek?.weeklyDistance || 0;
  const longest = runs.reduce((best, run) => Number(run.distance_miles || 0) > Number(best?.distance_miles || 0) ? run : best, null);
  const latest = runs[0] || null;
  const daysSinceRun = latest?.date ? dateDaysApart(latest.date, todayKey()) : null;
  const longRunPercent = longest?.distance_miles ? Math.min(100, Math.round((Number(longest.distance_miles) / plan.targetDistance) * 100)) : 0;
  const recent = runs.slice(0, 6);
  const averageHr = average(recent.map((run) => run.average_heart_rate));
  const averageDistance = average(recent.map((run) => run.distance_miles));
  const daysElapsedThisWeek = Math.min(7, Math.max(1, dateDaysApart(weekStart, todayKey()) + 1));
  const expectedRunsByToday = targetRuns ? Math.min(targetRuns, Math.max(1, Math.ceil((targetRuns * daysElapsedThisWeek) / 7))) : 0;
  const expectedDistanceByToday = plannedDistance ? plannedDistance * (daysElapsedThisWeek / 7) : 0;

  let label = "Needs data";
  let tone = "neutral";
  let detail = plan.currentWeek?.trainingLoad === "full_deload_overlap"
    ? "This week overlaps a planned full deload; required running is reduced to the available non-deload dates."
    : `Run plan targets ${targetRuns} runs and ${compactNumber(plannedDistance, 1)} mi this week.`;
  if (targetRuns === 0) {
    label = "Planned deload";
    tone = "good";
  } else if (runs.length) {
    const enoughRuns = completedThisWeek >= expectedRunsByToday;
    const enoughDistance = !expectedDistanceByToday || week.distance >= expectedDistanceByToday * 0.75;
    const recentEnough = daysSinceRun === null || daysSinceRun <= 7;
    if (enoughRuns && enoughDistance && recentEnough) {
      label = "On track to plan";
      tone = "good";
      detail = `Logged ${completedThisWeek}/${targetRuns} weekly runs; by today the plan expects about ${expectedRunsByToday}.`;
    } else if (completedThisWeek > 0 || recentEnough) {
      label = "Building";
      tone = "watch";
      detail = `Logged ${completedThisWeek}/${targetRuns} weekly runs and ${compactNumber(week.distance, 1)} of ${compactNumber(plannedDistance, 1)} mi.`;
    } else {
      label = "Needs attention";
      tone = "danger";
      detail = `No logged run in ${daysSinceRun} days.`;
    }
  }

  if (plan.conflicts.length) {
    label = "Plan needs review";
    tone = "watch";
    detail = "Saved weekly workouts and the longer-term goal need reconciliation. See the review notes below.";
  }
  return {
    label,
    tone,
    detail,
    targetRuns,
    plannedRuns,
    plannedDistance,
    completedThisWeek,
    weekDistance: week.distance,
    expectedRunsByToday,
    expectedDistanceByToday,
    longest,
    longRunPercent,
    latest,
    daysSinceRun,
    averageHr,
    averageDistance,
    recent,
    plan
  };
}

function runMetricCard(label, value, detail) {
  return `
    <article>
      <span>${escapeHtml(value)}</span>
      <small>${escapeHtml(label)}</small>
      ${detail ? `<p>${escapeHtml(detail)}</p>` : ""}
    </article>
  `;
}

function renderRunPlanTable(plan, runs) {
  const table = document.createElement("div");
  table.className = "run-table run-plan-table";
  table.innerHTML = `
    <div class="run-table-row run-table-head run-plan-row">
      <span>Week</span>
      <span>Runs</span>
      <span>Distances</span>
      <span>Total</span>
      <span>Actual</span>
    </div>
  `;
  if (plan.weeks.length) {
    // The generated plan starts at the current week; surface recent past
    // weeks that already have logged runs so history isn't invisible.
    const pastWeeks = [];
    let cursor = addDays(plan.weeks[0].weekStart, -7);
    for (let i = 0; i < 8; i += 1) {
      const summary = runWeekSummary(runs, cursor);
      if (summary.runs.length) pastWeeks.unshift(summary);
      cursor = addDays(cursor, -7);
    }
    pastWeeks.forEach((summary) => {
      const row = document.createElement("div");
      row.className = "run-table-row run-plan-row is-past";
      row.innerHTML = `
        <span data-label="Week">${escapeHtml(formatDate(summary.weekStart))} · logged</span>
        <span data-label="Runs">${escapeHtml(String(summary.runs.length))}</span>
        <span data-label="Distances">${escapeHtml(summary.runs.slice().reverse().map((run) => `${compactNumber(run.distance_miles || 0, 1)} mi`).join(" / "))}</span>
        <span data-label="Total">${escapeHtml(`${compactNumber(summary.distance, 1)} mi`)}</span>
        <span data-label="Actual">${escapeHtml(`${summary.runs.length} runs · ${compactNumber(summary.distance, 1)} mi`)}</span>
      `;
      table.append(row);
    });
  }

  plan.weeks.forEach((week, index) => {
    const actual = runWeekSummary(runs, week.weekStart);
    const row = document.createElement("div");
    row.className = `run-table-row run-plan-row${index === 0 ? " is-current" : ""}${week.isRaceWeek ? " is-race-week" : ""}`;
    row.innerHTML = `
      <span data-label="Week">${escapeHtml(formatDate(week.weekStart))}${week.isRaceWeek ? " · race" : ""} · ${escapeHtml(week.status.replaceAll("_", " "))}${week.trainingLoad !== "normal" ? ` · ${escapeHtml(week.trainingLoad.replaceAll("_", " "))}` : ""}</span>
      <span data-label="Runs">${escapeHtml(String(week.targetRuns))}</span>
      <span data-label="Distances">${week.status === "needs_review" ? "Awaiting coaching review" : escapeHtml(week.distances.map((distance) => `${distance} mi`).join(" / "))}</span>
      <span data-label="Total">${week.weeklyDistance === null ? "—" : escapeHtml(`${compactNumber(week.weeklyDistance, 1)} mi`)}</span>
      <span data-label="Actual">${escapeHtml(actual.runs.length ? `${actual.runs.length} runs · ${compactNumber(actual.distance, 1)} mi` : "-")}</span>
    `;
    table.append(row);
  });
  return table;
}

function renderRunTracking() {
  const runs = runActuals();
  const status = runPlanStatus(runs);
  elements.runDashboard.innerHTML = "";
  elements.runHistory.innerHTML = "";

  const statusPanel = document.createElement("section");
  statusPanel.className = `run-status-panel is-${status.tone}`;
  statusPanel.innerHTML = `
    <div>
      <p class="eyebrow">Readiness signal</p>
      <h3>${escapeHtml(status.label)}</h3>
      <p>${escapeHtml(status.detail)}</p>
      <p class="run-plan-note">${escapeHtml(status.plan.race.inferred ? `Race timing inferred as ${status.plan.race.label}. Set Race Date in Goals for a precise plan.` : `Race date: ${status.plan.race.label}.`)}</p>
    </div>
    <div class="run-progress">
      <div>
        <strong>${status.longRunPercent}%</strong>
        <span>of ${compactNumber(status.plan.targetDistance, 1)} mi covered by longest imported run</span>
      </div>
      <meter min="0" max="100" value="${status.longRunPercent}"></meter>
    </div>
  `;

  const metricGrid = document.createElement("div");
  metricGrid.className = "run-metric-grid";
  const longestDistance = status.longest?.distance_miles ? `${compactNumber(status.longest.distance_miles, 2)} mi` : "-";
  const latestDate = status.latest?.date ? formatDate(status.latest.date) : "-";
  const weekDistance = status.weekDistance ? `${compactNumber(status.weekDistance, 2)} mi` : "0 mi";
  const avgHr = status.averageHr ? `${compactNumber(status.averageHr, 0)} bpm` : "-";
  metricGrid.innerHTML = [
    runMetricCard("This week", `${status.completedThisWeek}/${status.targetRuns || status.plannedRuns.length || 0}`, `${weekDistance} logged`),
    runMetricCard("Plan long run", status.plan.currentWeek ? `${compactNumber(status.plan.currentWeek.longRun, 1)} mi` : "-", "current week target"),
    runMetricCard("Longest run", longestDistance, status.longest?.date ? `${formatDate(status.longest.date)} · ${status.longRunPercent}% of ${compactNumber(status.plan.targetDistance, 1)}` : "No run yet"),
    runMetricCard("Latest run", latestDate, status.latest ? `${compactNumber(status.latest.distance_miles || 0, 2)} mi · ${formatPaceFromActual(status.latest) || "pace -"}` : "No run yet"),
    runMetricCard("Recent avg HR", avgHr, status.averageDistance ? `${compactNumber(status.averageDistance, 2)} mi avg run` : "")
  ].join("");

  const planHeading = document.createElement("div");
  planHeading.className = "run-subsection-heading";
  planHeading.innerHTML = `
    <h3>Week-by-week run plan</h3>
    <p>Saved weeks match your workouts. Future weeks are provisional projections, subject to recovery and coaching review.</p>
    ${status.plan.conflicts.map(message => `<p class="run-plan-note">Review needed: ${escapeHtml(message)}</p>`).join("")}
  `;

  elements.runDashboard.append(statusPanel, metricGrid, planHeading, renderRunPlanTable(status.plan, runs));

  if (!runs.length) {
    elements.runHistory.innerHTML = `<div class="empty-state">No imported runs yet. Once Health Auto Export sends runs, this view will show pace, heart rate, route, and location history.</div>`;
    return;
  }

  const table = document.createElement("div");
  table.className = "run-table";
  table.innerHTML = `
    <div class="run-table-row run-table-head">
      <span>Date</span>
      <span>Distance</span>
      <span>Pace</span>
      <span>HR</span>
      <span>Location</span>
    </div>
  `;
  runs.forEach((run) => {
    const row = document.createElement("div");
    row.className = "run-table-row";
    row.innerHTML = `
      <span data-label="Date">${escapeHtml(formatDate(run.date))}</span>
      <span data-label="Distance">${escapeHtml(run.distance_miles ? `${compactNumber(run.distance_miles, 2)} mi` : "-")}</span>
      <span data-label="Pace">${escapeHtml(formatPaceFromActual(run) || "-")}</span>
      <span data-label="HR">${escapeHtml(`${run.average_heart_rate ? `${compactNumber(run.average_heart_rate, 0)} avg` : "-"}${run.max_heart_rate ? ` / ${compactNumber(run.max_heart_rate, 0)} max` : ""}`)}</span>
      <span data-label="Location">${escapeHtml(run.location || (run.route_map || run.route_shape ? "route saved" : "-"))}</span>
    `;
    table.append(row);
  });

  const cards = document.createElement("div");
  cards.className = "run-card-list";
  runs.slice(0, 8).forEach((run) => cards.append(renderActualCard(run)));
  elements.runHistory.append(table, cards);
}

function renderGoals() {
  const goals = state.data?.goals || {};
  elements.goalPrimary.value = goals.primary || "";
  elements.goalRaceDate.value = goals.race_date || "";
  elements.goalRunFrequency.value = goals.run_frequency_per_week ?? "";
  elements.goalStrengthFocus.value = Array.isArray(goals.strength_focus) ? goals.strength_focus.join(", ") : (goals.strength_focus || "");
  elements.goalBackHealth.value = goals.back_health || "";
  elements.goalRecovery.value = goals.recovery || "";
  elements.coachNotes.value = state.data?.coach_notes || "";
}

function resetPlanningPeriodForm() {
  elements.planningPeriodForm.reset();
  elements.planningPeriodId.value = "";
  elements.planningPeriodReason.value = "vacation";
  elements.planningPeriodLoad.value = "full_deload";
  elements.planningPeriodCancel.hidden = true;
}

function editPlanningPeriod(period) {
  elements.planningPeriodId.value = period.period_id;
  elements.planningPeriodTitle.value = period.title;
  elements.planningPeriodStart.value = period.start_date;
  elements.planningPeriodEnd.value = period.end_date;
  elements.planningPeriodReason.value = period.reason;
  elements.planningPeriodLoad.value = period.training_load;
  elements.planningPeriodNotes.value = period.notes || "";
  elements.planningPeriodCancel.hidden = false;
  elements.planningPeriodTitle.focus();
}

async function removePlanningPeriod(period) {
  if (!window.confirm(`Remove ${period.title}?`)) return;
  try {
    publishServerState(await api(`/api/planning-periods/${encodeURIComponent(period.period_id)}`, { method: "DELETE" }));
    await refreshCoachSummary();
    setMessage("Planning period removed.");
  } catch (error) {
    setMessage(error.message, true);
  }
}

function renderPlanningPeriods() {
  const periods = state.data?.planning_periods || [];
  elements.planningPeriodsList.innerHTML = "";
  if (!periods.length) {
    elements.planningPeriodsList.innerHTML = `<div class="empty-state">No vacation or deload periods recorded.</div>`;
    return;
  }
  periods.forEach((period) => {
    const card = document.createElement("article");
    card.className = "planning-period-card";
    const copy = document.createElement("div");
    const title = document.createElement("h4");
    title.textContent = period.title;
    const meta = document.createElement("p");
    meta.className = "activity-meta";
    meta.textContent = `${formatDate(period.start_date)}–${formatDate(period.end_date)} · ${period.reason.replaceAll("_", " ")} · ${period.training_load.replaceAll("_", " ")}`;
    copy.append(title, meta);
    if (period.notes) {
      const notes = document.createElement("p");
      notes.textContent = period.notes;
      copy.append(notes);
    }
    const actions = document.createElement("div");
    actions.className = "planning-period-card-actions";
    const edit = document.createElement("button");
    edit.className = "ghost-button";
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => editPlanningPeriod(period));
    const remove = document.createElement("button");
    remove.className = "ghost-button";
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => removePlanningPeriod(period));
    actions.append(edit, remove);
    card.append(copy, actions);
    elements.planningPeriodsList.append(card);
  });
}

function resetCoachMemoryForm() {
  elements.coachMemoryForm.reset();
  elements.coachMemoryId.value = "";
  elements.coachMemoryKind.value = "preference";
  elements.coachMemoryCategory.value = "planning";
  elements.coachMemoryCancel.hidden = true;
  elements.coachMemoryKey.disabled = false;
}

function editCoachMemory(memory) {
  elements.coachMemoryId.value = memory.memory_id;
  elements.coachMemoryKey.value = memory.key;
  elements.coachMemoryKind.value = memory.kind;
  elements.coachMemoryCategory.value = memory.category;
  elements.coachMemoryText.value = memory.text;
  elements.coachMemoryForm.dataset.version = memory.version || 1;
  document.querySelector("#coach-memory-rule").value = memory.rule?.sequence || "";
  document.querySelector("#coach-memory-from").value = memory.effective_from || "";
  document.querySelector("#coach-memory-expires").value = memory.expires_at || "";
  elements.coachMemoryKey.disabled = true;
  elements.coachMemoryCancel.hidden = false;
  elements.coachMemoryText.focus();
}

async function removeCoachMemory(memory) {
  if (!window.confirm(`Forget “${memory.text}”?`)) return;
  try {
    const response = await api(`/api/coach-memories/${encodeURIComponent(memory.memory_id)}`, { method: "DELETE" });
    state.data.coach_memories = response.coach_memories;
    renderCoachMemories();
    await refreshCoachSummary();
    setMessage("Memory removed.");
  } catch (error) {
    setMessage(error.message, true);
  }
}

function renderCoachMemories() {
  const memories = state.data?.coach_memories || [];
  elements.coachMemoriesList.innerHTML = "";
  const review = state.data?.coaching_brief?.decision_review;
  if (review?.memories?.length) {
    const summary = document.createElement("p");
    summary.className = "run-plan-note";
    const pending = review.memories.filter(m => m.status === "needs_review").length;
    summary.textContent = pending ? `${pending} saved coaching decisions need review in this week's plan.` : "This week's coach has recorded how each saved decision was handled.";
    elements.coachMemoriesList.append(summary);
  }
  if (!memories.length) {
    elements.coachMemoriesList.innerHTML = `<div class="empty-state">No structured memories yet. Ask GPT to remember a durable coaching preference, fact, or constraint.</div>`;
    return;
  }
  memories.forEach((memory) => {
    const card = document.createElement("article");
    card.className = "coach-memory-card";
    const copy = document.createElement("div");
    const meta = document.createElement("p");
    meta.className = "activity-meta";
    const expired = memory.expires_at && memory.expires_at < todayKey();
    meta.textContent = `${memory.kind} · ${memory.category} · version ${memory.version || 1}${expired ? " · expired" : ""}${memory.expires_at ? ` · through ${memory.expires_at}` : ""}`;
    const text = document.createElement("p");
    text.textContent = memory.text;
    copy.append(meta, text);
    const decision = review?.memories?.find(m => m.key === memory.key);
    if (decision) {
      const application = document.createElement("p");
      application.className = "activity-meta";
      application.textContent = `Weekly plan: ${decision.status.replaceAll("_", " ")} — ${decision.explanation}`;
      copy.append(application);
    }
    if (memory.source_quote) {
      const source = document.createElement("p");
      source.className = "activity-meta";
      source.textContent = `You said: “${memory.source_quote}”`;
      copy.append(source);
    }
    if (memory.rule?.sequence === "alternate_sets") {
      const rule = document.createElement("p");
      rule.textContent = "Weekly plans must alternate individual sets or explain an exception.";
      copy.append(rule);
    }
    const actions = document.createElement("div");
    actions.className = "planning-period-card-actions";
    const edit = document.createElement("button");
    edit.className = "ghost-button";
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => editCoachMemory(memory));
    const remove = document.createElement("button");
    remove.className = "ghost-button";
    remove.type = "button";
    remove.textContent = "Forget";
    remove.addEventListener("click", () => removeCoachMemory(memory));
    actions.append(edit, remove);
    card.append(copy, actions);
    elements.coachMemoriesList.append(card);
  });
}

function render() {
  const scrollX = window.scrollX || 0;
  const scrollY = window.scrollY || 0;
  const editing = captureTodayEditingField();
  activeAutosaveFlushers.clear();
  updateOverview();
  renderToday();
  renderWeek();
  renderLibrary();
  renderGoals();
  renderCoachMemories();
  renderPlanningPeriods();
  renderGear();
  renderActuals();
  renderRunTracking();
  // Replacing #today-list drops the focused set field and, in mobile Safari,
  // jumps the page to the top again on the next frame. Restore now, and again
  // on that frame unless the user actually touched the page in between.
  let userInputSinceRebuild = false;
  const markUserInput = () => { userInputSinceRebuild = true; };
  const inputEvents = ["pointerdown", "touchstart", "wheel", "keydown"];
  const inputListenerOptions = { capture: true, passive: true };
  inputEvents.forEach((type) => window.addEventListener(type, markUserInput, inputListenerOptions));
  const stopWatchingInput = () => {
    inputEvents.forEach((type) => window.removeEventListener(type, markUserInput, inputListenerOptions));
  };
  restoreTodayEditingViewport(scrollX, scrollY, editing);
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => {
      stopWatchingInput();
      if (!userInputSinceRebuild) restoreTodayEditingViewport(scrollX, scrollY, editing);
    });
  } else {
    stopWatchingInput();
  }
}

async function loadState() {
  try {
    state.data = await api("/api/state");
    setBackendStatus(true);
    render();
    await refreshCoachSummary();
  } catch (error) {
    setBackendStatus(false);
    setMessage(error.message, true);
  }
}

// Checks tapped while an earlier save is still in flight. The response for the
// earlier tap does not know about them; painting that snapshot alone would
// uncheck the later taps until their own responses arrived.
const pendingActivityWrites = [];

function applyActivityPayload(root, activityId, payload) {
  const activities = root?.active_plan?.activities || [];
  for (const activity of activities) {
    if (activity.activity_id !== activityId) continue;
    const completion = {
      completed: Boolean(activity.completion?.completed),
      completed_at: activity.completion?.completed_at || null,
      logged_date: activity.completion?.logged_date || null,
      subtasks: { ...(activity.completion?.subtasks || {}) }
    };
    if (!payload.subtask_id && typeof payload.completed === "boolean") {
      completion.completed = payload.completed;
      completion.logged_date = payload.completed ? (payload.logged_date || completion.logged_date) : null;
      if (!payload.completed) completion.completed_at = null;
    }
    if (payload.subtask_id) completion.subtasks[String(payload.subtask_id)] = Boolean(payload.completed);
    if (payload.subtasks && typeof payload.subtasks === "object") {
      for (const [id, completed] of Object.entries(payload.subtasks)) {
        completion.subtasks[id] = Boolean(completed);
      }
    }
    activity.completion = completion;
  }
}

function publishServerState(snapshot, { rerender = true } = {}) {
  rememberActivitySnapshot(snapshot);
  if (rerender) render();
}

function rememberActivitySnapshot(snapshot) {
  const incoming = Number(snapshot && snapshot.revision);
  const current = Number(state.data && state.data.revision);
  const stale = Number.isFinite(incoming) && Number.isFinite(current) && current > 0 && incoming < current;
  const base = stale ? state.data : snapshot;
  if (!base) return;
  if (!pendingActivityWrites.length) {
    if (!stale) state.data = snapshot;
    return;
  }
  // Copy before overlaying taps that have not saved yet, so a shared response
  // object is not treated as already stored on the server.
  const next = JSON.parse(JSON.stringify(base));
  for (const item of pendingActivityWrites) applyActivityPayload(next, item.activityId, item.payload);
  state.data = next;
}

async function updateActivity(activityId, payload, options = {}) {
  const { rerender = true } = options;
  const pending = { activityId, payload };
  pendingActivityWrites.push(pending);
  try {
    const next = await api(`/api/activities/${encodeURIComponent(activityId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
    const index = pendingActivityWrites.indexOf(pending);
    if (index >= 0) pendingActivityWrites.splice(index, 1);
    publishServerState(next, { rerender });
    const summaryPromise = refreshCoachSummary();
    if (rerender) await summaryPromise;
    else summaryPromise.catch(() => {});
    return true;
  } catch (error) {
    const index = pendingActivityWrites.indexOf(pending);
    if (index >= 0) pendingActivityWrites.splice(index, 1);
    setMessage(error.message, true);
    await loadState();
    if (pendingActivityWrites.length && state.data) {
      const next = JSON.parse(JSON.stringify(state.data));
      for (const item of pendingActivityWrites) applyActivityPayload(next, item.activityId, item.payload);
      state.data = next;
      render();
    }
    return false;
  }
}

async function saveFeedback(activityId, payload, options = {}) {
  const { silent = false, rerender = true } = options;
  try {
    publishServerState(await api(`/api/activities/${encodeURIComponent(activityId)}/feedback`, {
      method: "POST",
      body: JSON.stringify(payload)
    }), { rerender });
    const summaryPromise = refreshCoachSummary();
    if (rerender) {
      await summaryPromise;
    } else {
      summaryPromise.catch(() => {});
    }
    if (!silent) setMessage("Feedback saved.");
  } catch (error) {
    if (!silent) setMessage(error.message, true);
    throw error;
  }
}

async function saveExerciseLog(activityId, payload, options = {}) {
  const { silent = false, rerender = true } = options;
  try {
    publishServerState(await api(`/api/activities/${encodeURIComponent(activityId)}/exercise-log`, {
      method: "POST",
      body: JSON.stringify(payload)
    }), { rerender });
    const summaryPromise = refreshCoachSummary();
    if (rerender) {
      await summaryPromise;
    } else {
      summaryPromise.catch(() => {});
    }
    if (!silent) setMessage("Exercise volume saved.");
  } catch (error) {
    if (!silent) setMessage(error.message, true);
    throw error;
  }
}

async function linkActivityActual(activityId, actualId) {
  try {
    publishServerState(await api(`/api/activities/${encodeURIComponent(activityId)}/actual-link`, {
      method: "POST",
      body: JSON.stringify({ actual_id: actualId || null })
    }));
    await refreshCoachSummary();
    setMessage(actualId ? "Actual linked." : "Actual link cleared.");
    return true;
  } catch (error) {
    setMessage(error.message, true);
    throw error;
  }
}

function parseTextareaJson(textarea) {
  const text = textarea.value.trim();
  if (!text) throw new Error("Paste JSON first.");
  return JSON.parse(text);
}

async function refreshCoachSummary() {
  const summary = await api("/api/coach-summary");
  elements.coachSummary.value = summary.summary_text;
  return summary;
}

elements.tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.activeView = button.dataset.view;
    elements.tabButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    elements.views.forEach((view) => view.classList.toggle("is-active", view.id === state.activeView));
  });
});

elements.refreshButton.addEventListener("click", loadState);

elements.completeWorkout.addEventListener("click", async () => {
  const pending = todaysList().filter((activity) => !activity.completion?.completed);
  if (!pending.length) return;
  await flushActiveAutosaves();
  for (const activity of pending) {
    await updateActivity(activity.activity_id, {
      completed: true,
      logged_date: todayKey()
    });
  }
});

elements.writeAccessButton.addEventListener("click", async () => {
  try {
    if (state.writeAccess) {
      await lockWriteAccess("Saves locked.");
      return;
    }
    await requestWriteAccess();
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.unlockForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.unlockError.textContent = "";
  try {
    const unlocked = await submitUnlockPassword(elements.unlockPassword.value);
    closeUnlockModal(Boolean(unlocked));
  } catch (error) {
    elements.unlockError.textContent = error.message;
  }
});

elements.unlockCancel.addEventListener("click", () => {
  closeUnlockModal(false);
});

elements.unlockModal.addEventListener("click", (event) => {
  if (event.target === elements.unlockModal) closeUnlockModal(false);
});

elements.movementSheetClose?.addEventListener("click", () => closeMovementSheet());
elements.movementSheet?.addEventListener("click", (event) => {
  if (event.target === elements.movementSheet) closeMovementSheet();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !elements.unlockModal.hidden) closeUnlockModal(false);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushActiveAutosaves();
});

window.addEventListener("pagehide", () => {
  flushActiveAutosaves();
});

elements.todaySwitchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.todayOverrideActivityId = elements.todaySwitchSelect.value || null;
  renderToday();
});

elements.clearSwitchButton.addEventListener("click", () => {
  state.todayOverrideActivityId = null;
  renderToday();
});

elements.planImportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const payload = parseTextareaJson(elements.planJson);
    publishServerState(await api("/api/plans/import", {
      method: "POST",
      body: JSON.stringify(payload)
    }));
    elements.planJson.value = "";
    await refreshCoachSummary();
    setMessage("Plan imported and activated.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.goalsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const goals = {
      ...(state.data?.goals || {}),
      primary: elements.goalPrimary.value.trim(),
      race_date: elements.goalRaceDate.value || null,
      run_frequency_per_week: elements.goalRunFrequency.value ? Number(elements.goalRunFrequency.value) : null,
      run_plan: state.data?.goals?.run_plan || null,
      strength_focus: elements.goalStrengthFocus.value.split(",").map((item) => item.trim()).filter(Boolean),
      back_health: elements.goalBackHealth.value.trim(),
      recovery: elements.goalRecovery.value.trim()
    };
    publishServerState(await api("/api/goals", {
      method: "PUT",
      body: JSON.stringify({ goals })
    }));
    await refreshCoachSummary();
    setMessage("Goals saved.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.planningPeriodForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const period = {
      ...(elements.planningPeriodId.value ? { period_id: elements.planningPeriodId.value } : {}),
      title: elements.planningPeriodTitle.value.trim(),
      start_date: elements.planningPeriodStart.value,
      end_date: elements.planningPeriodEnd.value,
      reason: elements.planningPeriodReason.value,
      training_load: elements.planningPeriodLoad.value,
      notes: elements.planningPeriodNotes.value.trim()
    };
    publishServerState(await api("/api/planning-periods/upsert", {
      method: "POST",
      body: JSON.stringify({ planning_periods: [period] })
    }));
    resetPlanningPeriodForm();
    await refreshCoachSummary();
    setMessage("Planning period saved.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.planningPeriodCancel.addEventListener("click", resetPlanningPeriodForm);

elements.coachNotesForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    publishServerState(await api("/api/coach-notes", {
      method: "PUT",
      body: JSON.stringify({ coach_notes: elements.coachNotes.value })
    }));
    await refreshCoachSummary();
    setMessage("Coach notes saved.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.coachMemoryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const coachMemory = {
      ...(elements.coachMemoryId.value ? { memory_id: elements.coachMemoryId.value } : {}),
      key: elements.coachMemoryKey.value.trim(),
      kind: elements.coachMemoryKind.value,
      category: elements.coachMemoryCategory.value,
      text: elements.coachMemoryText.value.trim(),
      ...(elements.coachMemoryId.value ? { expected_version: Number(elements.coachMemoryForm.dataset.version) } : {}),
      rule: document.querySelector("#coach-memory-rule").value ? { sequence: "alternate_sets" } : null,
      effective_from: document.querySelector("#coach-memory-from").value || null,
      expires_at: document.querySelector("#coach-memory-expires").value || null
    };
    const response = await api("/api/coach-memories/upsert", {
      method: "POST",
      body: JSON.stringify({ coach_memories: [coachMemory] })
    });
    state.data.coach_memories = response.coach_memories;
    resetCoachMemoryForm();
    renderCoachMemories();
    await refreshCoachSummary();
    setMessage("Memory saved.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.coachMemoryCancel.addEventListener("click", resetCoachMemoryForm);

elements.actualsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const payload = parseTextareaJson(elements.actualsJson);
    publishServerState(await api("/api/health/import", {
      method: "POST",
      body: JSON.stringify(payload)
    }));
    await refreshCoachSummary();
    setMessage("Actuals imported.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.gearGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-copy-gear]");
  if (!button) return;
  const item = (state.data?.gear || []).find((gear) => gear.gear_id === button.dataset.copyGear);
  if (!item) return;
  elements.gearJson.value = JSON.stringify(item, null, 2);
});

elements.gearForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const payload = parseTextareaJson(elements.gearJson);
    publishServerState(await api("/api/gear/upsert", {
      method: "POST",
      body: JSON.stringify(payload)
    }));
    elements.gearJson.value = "";
    await refreshCoachSummary();
    setMessage("Gear saved.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

elements.copySummaryButton.addEventListener("click", async () => {
  try {
    const summary = await refreshCoachSummary();
    await navigator.clipboard.writeText(summary.summary_text);
    setMessage("Coach summary copied.");
  } catch (error) {
    setMessage(error.message, true);
  }
});

window.localStorage.removeItem("coach_loop_api_token");
updateWriteAccessUi();
refreshWriteSession()
  .catch(() => {
    state.writeAccess = false;
    updateWriteAccessUi();
  })
  .finally(loadState);

// Keep the screen awake while the app is open (Screen Wake Lock API).
// Re-request on return to the tab, since the lock releases on hide.
let screenWakeLock = null;

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    screenWakeLock = await navigator.wakeLock.request("screen");
  } catch {
    // Denied (e.g. Low Power Mode) — retried on next visibility/tap.
  }
}

function isPreservedFormControl(control) {
  const type = String(control.getAttribute("type") || control.type || "").toLowerCase();
  return !["button", "submit", "reset", "image", "file"].includes(type);
}

function preservedControlRow(control) {
  return control.closest(".subtask-row, .exercise-log-row, .feedback-grid, .actual-link-form");
}

function preservedExerciseId(control) {
  const row = preservedControlRow(control);
  const subtaskId = control.dataset.subtaskId
    || row?.querySelector("[data-subtask-id]")?.dataset.subtaskId
    || "";
  // Subtask rows and standalone exercise-log rows both set data-exercise-id.
  return row?.dataset.exerciseId || subtaskId;
}

function preservedControlIdentity(control) {
  const card = control.closest("[data-activity-id]");
  const exerciseId = preservedExerciseId(control);
  return [
    card?.dataset.activityId || "",
    exerciseId,
    control.getAttribute("name") || control.id || "",
    String(control.getAttribute("type") || control.tagName || "").toLowerCase()
  ].join("\u0000");
}

function durationPairControls(control) {
  const row = control.closest(".subtask-row, .exercise-log-row");
  if (!row) return null;
  const value = row.querySelector('input[name="duration_value"]');
  const unit = row.querySelector('select[name="duration_unit"]');
  if (!value || !unit || (control !== value && control !== unit)) return null;
  return { value, unit };
}

function durationPairKey(control) {
  const card = control.closest("[data-activity-id]");
  return `${card?.dataset.activityId || ""}\u0000${preservedExerciseId(control)}`;
}

function durationSeconds(value, unit) {
  if (value === "" || value == null) return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return String(Math.round(number * (unit === "min" ? 60 : 1)));
}

function snapshotPreservedControls(root, { onlyUserEdited = false } = {}) {
  if (!root) return [];
  const controls = [...root.querySelectorAll("input, textarea, select")].filter(isPreservedFormControl);
  const seen = new Map();
  const indexed = controls.map((control) => {
    const base = preservedControlIdentity(control);
    const index = seen.get(base) || 0;
    seen.set(base, index + 1);
    const pair = durationPairControls(control);
    const checkable = control.type === "checkbox" || control.type === "radio";
    return {
      control,
      id: `${base}\u0000${index}`,
      value: control.value,
      checked: checkable ? control.checked : false,
      checkable,
      name: control.getAttribute("name") || "",
      pairKey: pair ? durationPairKey(control) : ""
    };
  });
  if (!onlyUserEdited) return indexed.map(({ control, ...record }) => record);
  const keep = new Set();
  for (const item of indexed) {
    const pair = durationPairControls(item.control);
    // A duration is the number and the unit. Restoring only the number turns
    // a saved 2.5 min (150 sec) back into 2.5 sec.
    const pairEdited = pair && (pair.value.dataset.userEdited === "true" || pair.unit.dataset.userEdited === "true");
    if (item.control.dataset.userEdited === "true" || pairEdited) keep.add(item.control);
  }
  return indexed.filter((item) => keep.has(item.control)).map(({ control, ...record }) => record);
}

function restorePreservedControls(root, records) {
  if (!root || !records.length) return;
  const seen = new Map();
  const byId = new Map();
  for (const control of root.querySelectorAll("input, textarea, select")) {
    if (!isPreservedFormControl(control)) continue;
    const base = preservedControlIdentity(control);
    const index = seen.get(base) || 0;
    seen.set(base, index + 1);
    byId.set(`${base}\u0000${index}`, control);
  }
  const skip = new Set();
  const pairs = new Map();
  for (const record of records) {
    if (!record.pairKey || (record.name !== "duration_value" && record.name !== "duration_unit")) continue;
    if (!pairs.has(record.pairKey)) pairs.set(record.pairKey, {});
    pairs.get(record.pairKey)[record.name] = record;
  }
  for (const group of pairs.values()) {
    if (!group.duration_value || !group.duration_unit) {
      if (group.duration_value) skip.add(group.duration_value);
      if (group.duration_unit) skip.add(group.duration_unit);
      continue;
    }
    const valueControl = byId.get(group.duration_value.id);
    const unitControl = byId.get(group.duration_unit.id);
    skip.add(group.duration_value);
    skip.add(group.duration_unit);
    if (!valueControl || !unitControl) continue;
    const shown = durationSeconds(valueControl.value, unitControl.value);
    const edited = durationSeconds(group.duration_value.value, group.duration_unit.value);
    // The rebuilt card already shows this length, possibly as 150 sec instead
    // of 2.5 min. Leave that canonical display in place.
    if (shown === edited) continue;
    valueControl.value = group.duration_value.value;
    unitControl.value = group.duration_unit.value;
    valueControl.dataset.userEdited = "true";
    unitControl.dataset.userEdited = "true";
  }
  for (const record of records) {
    if (skip.has(record)) continue;
    const control = byId.get(record.id);
    if (!control) continue;
    if (record.checkable) {
      if (control.checked === record.checked) continue;
      control.checked = record.checked;
    } else if (control.value === record.value) {
      continue;
    } else {
      control.value = record.value;
    }
    control.dataset.userEdited = "true";
  }
}

// Goals, coach notes, and the other explicit-save forms are not date-dependent.
// Rebuilding them from state.data would drop text the user has not submitted.
// Today and Week have to be rebuilt so the date, fallback, and today marker
// stay current. Only fields the user actually edited are copied back; an
// untouched duplicate of the same activity must pick up the saved value.
function renderForNewLocalDate() {
  const preserved = [
    { root: elements.todaySwitchForm, records: snapshotPreservedControls(elements.todaySwitchForm) },
    { root: elements.todayList, records: snapshotPreservedControls(elements.todayList, { onlyUserEdited: true }) },
    { root: elements.weekGrid, records: snapshotPreservedControls(elements.weekGrid, { onlyUserEdited: true }) }
  ];
  activeAutosaveFlushers.clear();
  updateOverview();
  renderToday();
  renderWeek();
  for (const entry of preserved) restorePreservedControls(entry.root, entry.records);
  renderRunTracking();
  renderCoachMemories();
}

async function rerenderIfDateChanged() {
  if (!lastRenderedTodayDateKey || !shouldRerenderForNewDate(lastRenderedTodayDateKey)) return;
  // Workout feedback and exercise logs already autosave. Flush those timers
  // before their cards are rebuilt. Do not write Goals or Coach Notes here.
  dateRefreshInProgress = true;
  try {
    await flushActiveAutosaves();
    renderForNewLocalDate();
  } finally {
    dateRefreshInProgress = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    requestWakeLock();
    void rerenderIfDateChanged();
  }
});
window.addEventListener("pointerdown", () => {
  if (!screenWakeLock || screenWakeLock.released) requestWakeLock();
}, { passive: true });
requestWakeLock();
