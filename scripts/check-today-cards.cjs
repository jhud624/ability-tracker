// Standalone browser check. Run with node scripts/check-today-cards.cjs
// where playwright-core and Google Chrome are installed. All requests are local fixtures.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");
const fixture = require("../test/fixtures/today-cards.json");

function measureCards() {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  const rect = e => e.getBoundingClientRect();
  const nav = rect(document.querySelector(".tabbar"));
  check(document.documentElement.scrollWidth <= innerWidth, "Page overflow");
  const heights = {};
  let visible = 0;
  for (const card of document.querySelectorAll("#today-list .exercise-entry-row")) {
    const id = card.dataset.exerciseId;
    const bounds = rect(card);
    heights[id] = bounds.height;
    if (bounds.top >= nav.bottom && bounds.bottom <= innerHeight) visible++;
    check(card.scrollWidth <= card.clientWidth, id + " overflow");
    const targets = [...card.querySelectorAll("input, select, button:not([hidden])")]
      .map(e => e.type === "checkbox" ? e.labels[0] : e);
    const fields = targets.filter(e => e.closest(".exercise-fields"));
    for (const [i, target] of targets.entries()) {
      const a = rect(target);
      const label = id + " " + (target.name || target.className);
      check(a.height >= 40 && a.width >= 40, label + " too small");
      check(a.left >= bounds.left && a.right <= bounds.right, label + " outside card");
      if (target.matches("input, select")) {
        check(parseFloat(getComputedStyle(target).fontSize) >= 16, label + " zoom risk");
      }
      for (const other of targets.slice(i + 1)) {
        const b = rect(other);
        check(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          label + " overlaps " + (other.name || other.className));
      }
    }
    check(fields.every(e => Math.abs(rect(e).top - rect(fields[0]).top) < 1), id + " split input row");
    for (const el of card.querySelectorAll(".exercise-fields label, .exercise-log-meta > span")) {
      check(el.scrollWidth <= el.clientWidth + 1, id + " clipped " + el.className);
    }
    const cue = card.querySelector(".exercise-target");
    check(rect(cue).height <= 2 * parseFloat(getComputedStyle(cue).lineHeight) + 1, id + " long cue");
    const footer = card.querySelector(".exercise-log-meta");
    check(rect(footer).height <= 22, id + " wrapped footer");
  }
  return { heights, visible };
}

async function exerciseCards(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, timezoneId: "America/New_York" });
  const state = structuredClone(fixture);
  const today = state.active_plan.activities[1];
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-20T15:00:00Z"));
  await page.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== "http://coach.test") return route.abort();
    if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204 });
    if (!url.pathname.startsWith("/api/")) {
      return route.fulfill({ path: path.join(__dirname, "..", url.pathname === "/" ? "index.html" : url.pathname) });
    }
    if (url.pathname === "/api/session") return route.fulfill({ json: { authenticated: true } });
    if (url.pathname === "/api/coach-summary") return route.fulfill({ json: { summary_text: "Fixture" } });
    if (req.method() === "POST") {
      const log = req.postDataJSON();
      today.exercise_logs[log.exercise_id] = log;
    }
    if (req.method() === "PATCH") {
      const patch = req.postDataJSON();
      today.completion.subtasks[patch.subtask_id] = patch.completed;
    }
    return route.fulfill({ json: state });
  });
  const card = id => page.locator(`#today-list [data-exercise-id="${id}"]`);
  const align = async () => {
    await card("curl").waitFor();
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await card("curl").evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 60));
  };
  await page.goto("http://coach.test/");
  await align();
  const initial = await page.evaluate(measureCards);
  console.log(width, height, initial);
  assert.equal(initial.visible, 4);
  const before = { curl: 246.41, tib: 246.41, plank: 300.55, hold: 358.11 };
  for (const [id, original] of Object.entries(before)) {
    assert.ok(initial.heights[id] <= original * 0.6, id + " height");
  }
  // Timed modes currently have no prefill. Exercise the tightest layout
  // with a visible action too, without manufacturing a log.
  const timedActions = page.locator("#today-list .exercise-fields:has(select) .suggestion-use");
  await timedActions.evaluateAll(buttons => buttons.forEach(button => { button.hidden = false; }));
  await page.evaluate(measureCards);
  await timedActions.evaluateAll(buttons => buttons.forEach(button => { button.hidden = true; }));
  const scroll = await page.evaluate(() => scrollY);
  await card("hold").locator(".lib-link").tap();
  await page.locator("#movement-sheet .movement-guide-svg").waitFor();
  await page.locator("#movement-sheet-close").tap();
  await page.waitForFunction(() => document.activeElement.classList.contains("lib-link"));
  assert.equal(await page.evaluate(() => scrollY), scroll);

  for (const id of ["curl", "tib"]) {
    const checkbox = card(id).locator("[type=checkbox]");
    assert.equal(await checkbox.isChecked(), false);
    await card(id).locator(".suggestion-use").tap();
    await card(id).locator(":checked[type=checkbox]").waitFor();
  }
  assert.equal(today.exercise_logs.tib.weight_lbs, "0");
  for (const id of ["plank", "hold"]) {
    await card(id).locator("[name=duration_value]").fill("30");
    if (id === "hold") await card(id).locator("[name=weight_lbs]").fill("40");
    await card(id).locator("[name=sets]").fill("2");
    await card(id).locator(":checked[type=checkbox]").waitFor();
  }
  for (const input of await page.locator("#today-list .exercise-fields input").all()) {
    await input.tap();
    await page.waitForFunction(el => el.value && el.selectionStart === 0 && el.selectionEnd === el.value.length,
      await input.elementHandle());
  }
  assert.equal(await page.evaluate(() => scrollY), scroll);
  assert.equal((await page.evaluate(measureCards)).visible, 4);
  await card("curl").locator("select[name=title]").selectOption("Hammer curl");
  await card("curl").locator(".exercise-name", { hasText: "Hammer curl" }).waitFor();
  await card("curl").locator(".is-saved").waitFor();
  assert.equal((await page.evaluate(measureCards)).visible, 4);
  await page.reload();
  await align();
  assert.equal(await card("curl").locator(".exercise-name").textContent(), "Hammer curl");
  assert.equal((await page.evaluate(measureCards)).visible, 4);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await exerciseCards(browser, 390, 844);
    await exerciseCards(browser, 420, 800);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
