const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

// Rapid Today taps become concurrent read-modify-writes of one Redis blob.
// The lock used to be given up after ~4s of backoff (25 sleeps of 40+10*attempt
// ms) and was held for the full-document backup as well as the write. These
// delays stay above that budget unless the backup happens after the lock is
// released and a burst is allowed to finish.
const STORE_KEY = "coach-loop:rapid-test";
const BACKUP_KEY = `${STORE_KEY}:backups`;
const WRITES = 8;
const SET_DELAY_MS = 800;
const BACKUP_DELAY_MS = 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function createFakeRedis() {
  const values = new Map();
  const expires = new Map();
  const lists = new Map();

  function live(key) {
    const expiry = expires.get(key);
    if (expiry && Date.now() >= expiry) {
      values.delete(key);
      expires.delete(key);
    }
  }

  return {
    async get(key) {
      live(key);
      return values.has(key) ? clone(values.get(key)) : null;
    },
    async set(key, value, options = {}) {
      live(key);
      if (options.nx && values.has(key)) return null;
      values.set(key, clone(value));
      if (options.ex) expires.set(key, Date.now() + options.ex * 1000);
      else expires.delete(key);
      if (!options.nx && key === STORE_KEY) await sleep(SET_DELAY_MS);
      return "OK";
    },
    async del(key) {
      values.delete(key);
      expires.delete(key);
      return 1;
    },
    async eval(_script, keys, args) {
      const key = keys[0];
      live(key);
      if (values.get(key) !== args[0]) return 0;
      values.delete(key);
      expires.delete(key);
      return 1;
    },
    async lpush(key, value) {
      if (key === BACKUP_KEY) await sleep(BACKUP_DELAY_MS);
      const list = lists.get(key) || [];
      list.unshift(clone(value));
      lists.set(key, list);
      return list.length;
    },
    async ltrim(key, start, stop) {
      const list = lists.get(key) || [];
      lists.set(key, list.slice(start, stop + 1));
      return "OK";
    },
    async lrange(key, start, stop) {
      const list = lists.get(key) || [];
      return list.slice(start, stop + 1).map(clone);
    }
  };
}

const fakeRedis = createFakeRedis();
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "@upstash/redis") {
    return {
      Redis: class Redis {
        constructor() {
          return fakeRedis;
        }
      }
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

process.env.KV_REST_API_URL = "https://rapid-test.upstash.io";
process.env.KV_REST_API_TOKEN = "rapid-test-token";
process.env.COACH_LOOP_STORE_KEY = STORE_KEY;
delete process.env.VERCEL_ENV;

const { readStoreData, updateStoreData } = require("../storage");

test("rapid successive store writes all commit without a busy error", { timeout: 30000 }, async () => {
  const results = await Promise.allSettled(Array.from({ length: WRITES }, () =>
    updateStoreData(
      () => ({ counter: 0 }),
      (current) => ({ ...current, counter: Number(current.counter || 0) + 1 })
    )
  ));

  const failures = results.filter((result) => result.status === "rejected");
  assert.deepEqual(failures.map((result) => result.reason && result.reason.message), []);
  const counters = results.map((result) => result.value.counter).sort((a, b) => a - b);
  assert.deepEqual(counters, Array.from({ length: WRITES }, (_value, index) => index + 1));

  const stored = await readStoreData(() => ({ counter: 0 }));
  assert.equal(stored.counter, WRITES);
});
