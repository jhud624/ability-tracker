import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const require = createRequire(import.meta.url);
const { startServer } = require("../server.js");

// Keep the synthetic race ahead of today so the plan includes training weeks.
const futureRace = new Date();
futureRace.setUTCDate(futureRace.getUTCDate() + 16 * 7);
const raceDate = futureRace.toISOString().slice(0, 10);

function codeChallenge(verifier) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

async function startHttpServer() {
  const server = startServer(0);
  if (!server.listening) await once(server, "listening");
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}` };
}

test("Coach Loop MCP lists tools and can read the coach summary", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-mcp-race-test-`);
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/coach-loop-mcp.mjs"],
    cwd: process.cwd(),
    env: {
      COACH_LOOP_API_URL: url,
      PATH: process.env.PATH || ""
    },
    stderr: "pipe"
  });

  try {
    await client.connect(transport);
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name);
    assert.ok(names.includes("get_coach_summary"));
    assert.ok(names.includes("get_gear"));
    assert.ok(names.includes("upsert_gear"));
    assert.ok(names.includes("get_exercise_glossary"));
    assert.ok(names.includes("upsert_exercise_glossary"));
    assert.ok(names.includes("import_weekly_plan"));
    assert.ok(names.includes("update_day_plan"));
    assert.ok(names.includes("get_plan_week"));
    assert.ok(names.includes("set_activity_requirement"));
    assert.ok(names.includes("update_goals"));
    assert.ok(names.includes("patch_goals"));
    assert.ok(names.includes("apply_actual_workout"));
    assert.ok(names.includes("update_run_plan"));
    assert.ok(names.includes("get_run_plan"));
    assert.ok(names.includes("get_planning_periods"));
    assert.ok(names.includes("upsert_planning_periods"));
    assert.ok(names.includes("remove_planning_period"));
    assert.ok(names.includes("update_coach_notes"));
    assert.ok(names.includes("get_coaching_memories"));
    assert.ok(names.includes("upsert_coaching_memories"));
    assert.ok(names.includes("remove_coaching_memory"));
    assert.ok(names.includes("save_exercise_log"));
    assert.match(tools.tools.find((tool) => tool.name === "save_exercise_log").description, /per-side/);
    for (const name of ["import_weekly_plan", "update_day_plan"]) {
      assert.match(tools.tools.find((tool) => tool.name === name).description, /reps per side.*load per side.*LB \/ SIDE/, name);
    }
    assert.equal(tools.tools.find((tool) => tool.name === "get_coaching_memories").annotations.readOnlyHint, true);
    assert.equal(tools.tools.find((tool) => tool.name === "upsert_coaching_memories").annotations.destructiveHint, false);
    assert.equal(tools.tools.find((tool) => tool.name === "remove_coaching_memory").annotations.destructiveHint, true);

    const result = await client.callTool({ name: "get_coach_summary", arguments: {} });
    assert.equal(result.content[0].type, "text");
    assert.match(result.content[0].text, /Coach summary/);
    assert.doesNotMatch(result.content[0].text, /route_map|heart_rate_series|route_shape/);

    const stateResult = await client.callTool({ name: "get_state", arguments: {} });
    assert.equal(stateResult.content[0].type, "text");
    assert.doesNotMatch(stateResult.content[0].text, /route_map|heart_rate_series|route_shape/);

    // A sided weight without a basis is refused, because an older client may mean a total.
    const saveLog = (log) => client.callTool({
      name: "save_exercise_log",
      arguments: { activity_id: "mcp-weight", exercise_id: "bug", title: "Dead bug", sets: 2, reps: 10, ...log }
    });
    const savedBug = (toolResult) => JSON.parse(toolResult.content[0].text).exercise_logs["mcp-weight"].bug;
    const unstated = await saveLog({ weight_lbs: 40 });
    assert.equal(unstated.isError, true);
    assert.match(unstated.content[0].text, /weight_basis/);
    assert.equal(savedBug(await saveLog({ weight_lbs: 20, weight_basis: "per_side" })).total_weight_lbs, 800);
    const fromTotal = savedBug(await saveLog({ weight_lbs: 40, weight_basis: "total" }));
    assert.deepEqual([fromTotal.weight_lbs, fromTotal.weight_basis, fromTotal.total_weight_lbs], [20, "per_side", 800]);

    // The title is optional, so leaving it out must not lose the planned movement.
    const planned = await client.callTool({
      name: "import_weekly_plan",
      arguments: {
        plan: {
          week_start_date: "2026-12-14",
          goals: ["Keep training"],
          activities: [{
            activity_id: "mcp-weight",
            date: "2026-12-19",
            title: "Lift",
            type: "strength",
            subtasks: [{ subtask_id: "bug", title: "Dead bug — 2 sets of 10 reps per side" }]
          }]
        }
      }
    });
    assert.notEqual(planned.isError, true, planned.content[0].text);
    const untitled = await saveLog({ title: undefined, weight_lbs: 40 });
    assert.equal(untitled.isError, true);
    assert.match(untitled.content[0].text, /weight_basis/);
    const untitledPerSide = savedBug(await saveLog({ title: undefined, weight_lbs: 20, weight_basis: "per_side" }));
    assert.deepEqual(
      [untitledPerSide.title, untitledPerSide.weight_lbs, untitledPerSide.weight_basis, untitledPerSide.total_weight_lbs],
      ["Dead bug", 20, "per_side", 800]
    );

    await client.callTool({ name: "update_run_plan", arguments: { race_date: raceDate } });
    const runPlanResult = await client.callTool({ name: "get_run_plan", arguments: {} });
    assert.equal(runPlanResult.content[0].type, "text");
    assert.match(runPlanResult.content[0].text, /run_plan/);
    assert.match(runPlanResult.content[0].text, /planned_distances_miles/);
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});

test("Coach Loop MCP can remember, update, and forget one preference without replacing others", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-mcp-memory-test-`);
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-memory-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/coach-loop-mcp.mjs"],
    cwd: process.cwd(),
    env: {
      COACH_LOOP_API_URL: url,
      PATH: process.env.PATH || ""
    },
    stderr: "pipe"
  });

  try {
    await client.connect(transport);
    const memorySave = await client.callTool({
      name: "upsert_coaching_memories",
      arguments: {
        coach_memories: [
          { key: "run-prescription-style", kind: "preference", category: "running", text: "Prefer run prescriptions by distance." },
          { key: "workout-tone", kind: "preference", category: "communication", text: "Keep workout instructions concise." }
        ]
      }
    });
    assert.equal(JSON.parse(memorySave.content[0].text).receipt.status, "verified");
    await client.callTool({
      name: "upsert_coaching_memories",
      arguments: {
        coach_memories: [
          { key: "run-prescription-style", kind: "preference", category: "running", text: "Prefer run prescriptions by distance, not time." }
        ]
      }
    });

    const memoriesResult = await client.callTool({ name: "get_coaching_memories", arguments: {} });
    const memories = JSON.parse(memoriesResult.content[0].text).coach_memories;
    assert.equal(memories.length, 2);
    assert.equal(memories.find((memory) => memory.key === "run-prescription-style").text, "Prefer run prescriptions by distance, not time.");

    const communication = memories.find((memory) => memory.key === "workout-tone");
    await client.callTool({ name: "remove_coaching_memory", arguments: { memory_id: communication.memory_id } });
    const afterResult = await client.callTool({ name: "get_coaching_memories", arguments: {} });
    const after = JSON.parse(afterResult.content[0].text).coach_memories;
    assert.deepEqual(after.map((memory) => memory.key), ["run-prescription-style"]);
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});

test("Coach Loop MCP can patch goals and run plan without replacing goals", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-mcp-race-test-`);
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-run-plan-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/coach-loop-mcp.mjs"],
    cwd: process.cwd(),
    env: {
      COACH_LOOP_API_URL: url,
      PATH: process.env.PATH || ""
    },
    stderr: "pipe"
  });

  try {
    await client.connect(transport);
    await client.callTool({
      name: "patch_goals",
      arguments: {
        goals: {
          primary: "Half marathon test goal",
          back_health: "Preserve this field"
        }
      }
    });
    await client.callTool({
      name: "update_run_plan",
      arguments: {
        race_date: raceDate,
        weekly_runs: 4,
        peak_long_run_miles: 11,
        cutback_every_weeks: 4
      }
    });

    const stateResult = await client.callTool({ name: "get_state", arguments: {} });
    const state = JSON.parse(stateResult.content[0].text);
    assert.equal(state.goals.primary, "Half marathon test goal");
    assert.equal(state.goals.back_health, "Preserve this field");
    assert.equal(state.goals.race_date, raceDate);
    assert.equal(state.goals.run_frequency_per_week, 4);
    assert.equal(state.goals.run_plan.weekly_runs, 4);
    assert.equal(state.goals.run_plan.peak_long_run_miles, 11);

    const runPlanResult = await client.callTool({ name: "get_run_plan", arguments: {} });
    const runPlanPayload = JSON.parse(runPlanResult.content[0].text);
    assert.equal(runPlanPayload.run_plan.race.date, raceDate);
    assert.equal(runPlanPayload.run_plan.assumptions.weekly_runs, 4);
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});

test("Coach Loop MCP applies a full deload to the generated run plan", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-mcp-deload-test-`);
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-deload-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/coach-loop-mcp.mjs"],
    cwd: process.cwd(),
    env: {
      COACH_LOOP_API_URL: url,
      PATH: process.env.PATH || ""
    },
    stderr: "pipe"
  });

  try {
    await client.connect(transport);
    const initialResult = await client.callTool({ name: "get_run_plan", arguments: {} });
    const initial = JSON.parse(initialResult.content[0].text);
    const deloadWeek = initial.run_plan.weeks[1];
    assert.ok(deloadWeek);
    const end = new Date(`${deloadWeek.week_start}T12:00:00`);
    end.setDate(end.getDate() + 6);
    const endDate = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;

    await client.callTool({
      name: "upsert_planning_periods",
      arguments: {
        planning_periods: [{
          period_id: "period-test-deload",
          title: "Test deload",
          start_date: deloadWeek.week_start,
          end_date: endDate,
          reason: "planned_deload",
          training_load: "full_deload",
          notes: "No required running"
        }]
      }
    });

    const periodsResult = await client.callTool({ name: "get_planning_periods", arguments: {} });
    const periods = JSON.parse(periodsResult.content[0].text);
    assert.equal(periods[0].period_id, "period-test-deload");

    const adjustedResult = await client.callTool({ name: "get_run_plan", arguments: {} });
    const adjusted = JSON.parse(adjustedResult.content[0].text);
    const adjustedWeek = adjusted.run_plan.weeks.find((week) => week.week_start === deloadWeek.week_start);
    assert.equal(adjustedWeek.target_runs, 0);
    assert.deepEqual(adjustedWeek.planned_distances_miles, []);
    assert.equal(adjustedWeek.training_load, "full_deload_overlap");
    const returnWeek = adjusted.run_plan.weeks.find((week) => week.week_start > deloadWeek.week_start);
    assert.equal(returnWeek.training_load, "post_deload_return");
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});

test("Coach Loop hosted MCP endpoint works over Streamable HTTP", async () => {
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-http-test", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`));

  try {
    await client.connect(transport);
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name);
    assert.ok(names.includes("get_planning_context"));

    const result = await client.callTool({ name: "get_planning_context", arguments: {} });
    assert.equal(result.content[0].type, "text");
    assert.match(result.content[0].text, /gear/);
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Coach Loop hosted MCP writes persist through the protected API path", async () => {
  const previousEnv = {
    COACH_LOOP_API_TOKEN: process.env.COACH_LOOP_API_TOKEN,
    COACH_LOOP_DATA_DIR: process.env.COACH_LOOP_DATA_DIR
  };
  process.env.COACH_LOOP_API_TOKEN = "test-api-token";
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-hosted-mcp-write-test-`);

  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-http-write-test", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`));

  try {
    await client.connect(transport);
    await client.callTool({
      name: "patch_goals",
      arguments: {
        goals: {
          primary: "Persist hosted MCP writes"
        }
      }
    });
    await client.callTool({
      name: "upsert_exercise_glossary",
      arguments: {
        entries: [{
          canonical_name: "Dead bug",
          aliases: ["Dead bug core exercise"],
          description: "A floor-based trunk-control movement.",
          instructions: ["Lie on your back", "Brace gently", "Lower opposite arm and leg with control"],
          cues: ["Keep the low back quiet"],
          cautions: ["Reduce the range if the back arches"],
          equipment: ["floor mat"],
          source_title: "Dead Bug Exercise Guide",
          source_publisher: "Example Training Organization",
          source_url: "https://example.org/exercises/dead-bug"
        }]
      }
    });
    const glossaryResult = await client.callTool({ name: "get_exercise_glossary", arguments: {} });
    const glossary = JSON.parse(glossaryResult.content[0].text);
    assert.ok(Array.isArray(glossary), JSON.stringify(glossary));
    assert.equal(glossary.length, 1);
    assert.equal(glossary[0].canonical_name, "Dead bug");
    const response = await fetch(`${url}/api/state`, {
      headers: { authorization: "Bearer test-api-token" }
    });
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.goals.primary, "Persist hosted MCP writes");
    assert.equal(state.exercise_glossary[0].canonical_name, "Dead bug");
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test("Coach Loop OAuth flow protects MCP access", async () => {
  const previousEnv = {
    COACH_LOOP_API_TOKEN: process.env.COACH_LOOP_API_TOKEN,
    COACH_LOOP_OAUTH_PASSWORD: process.env.COACH_LOOP_OAUTH_PASSWORD,
    COACH_LOOP_REQUIRE_MCP_OAUTH: process.env.COACH_LOOP_REQUIRE_MCP_OAUTH
  };
  process.env.COACH_LOOP_API_TOKEN = "test-api-token";
  process.env.COACH_LOOP_OAUTH_PASSWORD = "test-owner-password";
  process.env.COACH_LOOP_REQUIRE_MCP_OAUTH = "true";

  const { server, url } = await startHttpServer();

  try {
    const metadata = await fetch(`${url}/.well-known/oauth-protected-resource`).then((response) => response.json());
    assert.deepEqual(metadata.authorization_servers, [url]);
    assert.equal(metadata.resource, `${url}/mcp`);

    const openidMetadata = await fetch(`${url}/.well-known/openid-configuration`).then((response) => response.json());
    assert.equal(openidMetadata.issuer, url);
    assert.equal(openidMetadata.token_endpoint, `${url}/oauth/token`);

    const registration = await fetch(`${url}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "OAuth test",
        redirect_uris: ["https://chat.openai.com/aip/callback"]
      })
    }).then((response) => response.json());
    assert.match(registration.client_id, /^coach_loop_/);

    const verifier = "oauth-test-verifier-with-enough-entropy";
    const authorizeParams = {
      response_type: "code",
      client_id: registration.client_id,
      redirect_uri: "https://chat.openai.com/aip/callback",
      code_challenge: codeChallenge(verifier),
      code_challenge_method: "S256",
      state: "state-123",
      scope: "coach:read coach:write",
      resource: `${url}/mcp`
    };

    const authorizePage = await fetch(`${url}/oauth/authorize?${new URLSearchParams(authorizeParams)}`);
    assert.equal(authorizePage.status, 200);
    assert.match(await authorizePage.text(), /Authorize Coach Loop/);

    const authorizeResponse = await fetch(`${url}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...authorizeParams,
        password: "test-owner-password"
      })
    });
    assert.equal(authorizeResponse.status, 302);
    const callbackUrl = new URL(authorizeResponse.headers.get("location"));
    assert.equal(callbackUrl.searchParams.get("state"), "state-123");
    const code = callbackUrl.searchParams.get("code");
    assert.ok(code);

    const tokenResponse = await fetch(`${url}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: registration.client_id,
        redirect_uri: "https://chat.openai.com/aip/callback",
        code_verifier: verifier,
        code
      })
    });
    assert.equal(tokenResponse.status, 200);
    const tokenPayload = await tokenResponse.json();
    assert.equal(tokenPayload.token_type, "Bearer");
    assert.ok(tokenPayload.access_token);

    const unauthenticated = await fetch(`${url}/mcp`, {
      headers: { accept: "application/json, text/event-stream" }
    });
    assert.equal(unauthenticated.status, 401);
    assert.match(unauthenticated.headers.get("www-authenticate"), /oauth-protected-resource/);

    const unsupportedStream = await fetch(`${url}/mcp`, {
      headers: {
        accept: "text/event-stream",
        authorization: `Bearer ${tokenPayload.access_token}`
      }
    });
    assert.equal(unsupportedStream.status, 405);
    assert.equal(unsupportedStream.headers.get("allow"), "POST, DELETE, OPTIONS");

    const client = new Client({ name: "coach-loop-oauth-test", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
      requestInit: {
        headers: {
          authorization: `Bearer ${tokenPayload.access_token}`
        }
      }
    });
    try {
      await client.connect(transport);
      const tools = await client.listTools();
      assert.ok(tools.tools.map((tool) => tool.name).includes("get_planning_context"));
    } finally {
      await client.close();
    }
  } finally {
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Coach Loop OAuth rejects redirect URIs not registered to the client", async () => {
  const previousEnv = {
    COACH_LOOP_API_TOKEN: process.env.COACH_LOOP_API_TOKEN,
    COACH_LOOP_OAUTH_PASSWORD: process.env.COACH_LOOP_OAUTH_PASSWORD,
    COACH_LOOP_REQUIRE_MCP_OAUTH: process.env.COACH_LOOP_REQUIRE_MCP_OAUTH
  };
  process.env.COACH_LOOP_API_TOKEN = "test-api-token";
  process.env.COACH_LOOP_OAUTH_PASSWORD = "test-owner-password";
  process.env.COACH_LOOP_REQUIRE_MCP_OAUTH = "true";

  const { server, url } = await startHttpServer();

  try {
    const registration = await fetch(`${url}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "OAuth redirect test",
        redirect_uris: ["https://chat.openai.com/aip/callback"]
      })
    }).then((response) => response.json());

    const verifier = "oauth-redirect-test-verifier";
    const authorizeParams = {
      response_type: "code",
      client_id: registration.client_id,
      redirect_uri: "https://attacker.example/callback",
      code_challenge: codeChallenge(verifier),
      code_challenge_method: "S256",
      scope: "coach:read coach:write",
      resource: `${url}/mcp`
    };

    const authorizePage = await fetch(`${url}/oauth/authorize?${new URLSearchParams(authorizeParams)}`);
    assert.equal(authorizePage.status, 400);
    assert.match(await authorizePage.text(), /redirect_uri is not registered/);
  } finally {
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Coach Loop MCP requires write scope for mutating tools", async () => {
  const previousEnv = {
    COACH_LOOP_API_TOKEN: process.env.COACH_LOOP_API_TOKEN,
    COACH_LOOP_OAUTH_PASSWORD: process.env.COACH_LOOP_OAUTH_PASSWORD,
    COACH_LOOP_REQUIRE_MCP_OAUTH: process.env.COACH_LOOP_REQUIRE_MCP_OAUTH
  };
  process.env.COACH_LOOP_API_TOKEN = "test-api-token";
  process.env.COACH_LOOP_OAUTH_PASSWORD = "test-owner-password";
  process.env.COACH_LOOP_REQUIRE_MCP_OAUTH = "true";

  const { server, url } = await startHttpServer();

  try {
    const registration = await fetch(`${url}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Read-only OAuth test",
        redirect_uris: ["https://chat.openai.com/aip/callback"]
      })
    }).then((response) => response.json());

    const verifier = "read-only-oauth-test-verifier";
    const authorizeParams = {
      response_type: "code",
      client_id: registration.client_id,
      redirect_uri: "https://chat.openai.com/aip/callback",
      code_challenge: codeChallenge(verifier),
      code_challenge_method: "S256",
      state: "read-only-state",
      scope: "coach:read",
      resource: `${url}/mcp`
    };

    const authorizeResponse = await fetch(`${url}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...authorizeParams,
        password: "test-owner-password"
      })
    });
    assert.equal(authorizeResponse.status, 302);
    const code = new URL(authorizeResponse.headers.get("location")).searchParams.get("code");
    assert.ok(code);

    const tokenResponse = await fetch(`${url}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: registration.client_id,
        redirect_uri: "https://chat.openai.com/aip/callback",
        code_verifier: verifier,
        code
      })
    });
    assert.equal(tokenResponse.status, 200);
    const tokenPayload = await tokenResponse.json();
    assert.equal(tokenPayload.scope, "coach:read");

    const client = new Client({ name: "coach-loop-read-only-test", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
      requestInit: {
        headers: {
          authorization: `Bearer ${tokenPayload.access_token}`
        }
      }
    });

    try {
      await client.connect(transport);
      const stateResult = await client.callTool({ name: "get_state", arguments: {} });
      assert.equal(stateResult.content[0].type, "text");
      await assert.rejects(
        () => client.callTool({ name: "update_goals", arguments: { goals: { primary: "Should not write" } } }),
        /Authorization|401|Unauthorized|MCP|error/i
      );
    } finally {
      await client.close();
    }
  } finally {
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    await new Promise((resolve) => server.close(resolve));
  }
});

test("set_activity_requirement updates one past-week activity and rejects unknown ids and invalid values", async () => {
  const previousDataDir = process.env.COACH_LOOP_DATA_DIR;
  process.env.COACH_LOOP_DATA_DIR = require("node:fs").mkdtempSync(`${require("node:os").tmpdir()}/coach-loop-mcp-requirement-test-`);
  const { server, url } = await startHttpServer();
  const client = new Client({ name: "coach-loop-requirement-test", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/coach-loop-mcp.mjs"],
    cwd: process.cwd(),
    env: {
      COACH_LOOP_API_URL: url,
      PATH: process.env.PATH || ""
    },
    stderr: "pipe"
  });

  try {
    await client.connect(transport);
    const tools = await client.listTools();
    const tool = tools.tools.find((item) => item.name === "set_activity_requirement");
    assert.ok(tool);
    assert.equal(tool.inputSchema.properties.activity_id.type, "string");
    assert.deepEqual(tool.inputSchema.properties.required_or_optional.enum, ["required", "optional"]);

    const past = await client.callTool({
      name: "import_weekly_plan",
      arguments: {
        plan: {
          week_start_date: "2020-01-06",
          goals: ["Past week"],
          activities: [
            {
              activity_id: "act-past-light-arms",
              date: "2020-01-08",
              title: "Light arms",
              type: "other",
              required_or_optional: "required",
              subtasks: []
            },
            {
              activity_id: "act-past-walk",
              date: "2020-01-06",
              title: "Easy walk",
              type: "other",
              required_or_optional: "required",
              subtasks: []
            }
          ]
        }
      }
    });
    assert.notEqual(past.isError, true);
    const current = await client.callTool({
      name: "import_weekly_plan",
      arguments: {
        plan: {
          week_start_date: "2026-11-16",
          goals: ["Later week"],
          activities: [{
            activity_id: "act-later-run",
            date: "2026-11-16",
            title: "Easy run",
            type: "run",
            required_or_optional: "required",
            subtasks: []
          }]
        }
      }
    });
    assert.notEqual(current.isError, true);

    const dayEdit = await client.callTool({
      name: "update_day_plan",
      arguments: {
        date: "2020-01-08",
        activities: [{ title: "Should not replace", type: "other", required_or_optional: "optional", subtasks: [] }]
      }
    });
    assert.equal(dayEdit.isError, true);

    const beforeWeek = await client.callTool({
      name: "get_plan_week",
      arguments: { date: "2020-01-08" }
    });
    assert.notEqual(beforeWeek.isError, true);
    const beforePayload = JSON.parse(beforeWeek.content[0].text);
    assert.equal(beforePayload.week_start_date, "2020-01-06");
    assert.equal(beforePayload.activities.find((activity) => activity.activity_id === "act-past-light-arms").required_or_optional, "required");
    const missingWeek = await client.callTool({
      name: "get_plan_week",
      arguments: { date: "1999-06-01" }
    });
    assert.equal(missingWeek.isError, true);
    assert.match(missingWeek.content[0].text, /No plan week/);

    const saved = await client.callTool({
      name: "set_activity_requirement",
      arguments: { activity_id: "act-past-light-arms", required_or_optional: "optional" }
    });
    assert.notEqual(saved.isError, true);
    const state = await fetch(`${url}/api/state`).then((response) => response.json());
    const activities = state.plans.flatMap((plan) => plan.activities);
    assert.equal(activities.find((activity) => activity.activity_id === "act-past-light-arms").required_or_optional, "optional");
    assert.equal(activities.find((activity) => activity.activity_id === "act-past-walk").required_or_optional, "required");
    assert.equal(state.active_plan.activities.some((activity) => activity.activity_id === "act-past-light-arms"), false);
    assert.notEqual(state.completions?.["act-past-light-arms"]?.completed, true);

    const unknown = await client.callTool({
      name: "set_activity_requirement",
      arguments: { activity_id: "missing-activity", required_or_optional: "required" }
    });
    assert.equal(unknown.isError, true);
    assert.match(unknown.content[0].text, /Activity not found/);

    let invalidResult = null;
    try {
      invalidResult = await client.callTool({
        name: "set_activity_requirement",
        arguments: { activity_id: "act-past-light-arms", required_or_optional: "sometimes" }
      });
    } catch (error) {
      invalidResult = { isError: true, content: [{ text: error.message }] };
    }
    assert.equal(invalidResult.isError, true, JSON.stringify(invalidResult));
    assert.match(invalidResult.content?.[0]?.text || "", /required|optional|invalid|enum/i);
  } finally {
    await client.close();
    await new Promise((resolve) => server.close(resolve));
    if (previousDataDir === undefined) delete process.env.COACH_LOOP_DATA_DIR;
    else process.env.COACH_LOOP_DATA_DIR = previousDataDir;
  }
});
