const assert = require("node:assert/strict");
const { cloudFields, restoreLocalFields, decideSync, stableJson } = require("../.test-build/utils/cloudSync");
const { CloudSyncEngine } = require("../.test-build/utils/cloudSyncEngine");

assert.deepEqual(cloudFields("students", { name: "Coach", attachments: "local file" }), { name: "Coach" });
assert.deepEqual(
  restoreLocalFields("students", { name: "New" }, { name: "Old", attachments: "local file" }),
  { name: "New", attachments: "local file" }
);
assert.deepEqual(
  cloudFields("settings", { appLock: "on", lastBackupAt: "today", currency: "GBP" }),
  { currency: "GBP" }
);
const template = { payload: JSON.stringify({ name: "Drill", attachments: "local file" }) };
assert.deepEqual(JSON.parse(cloudFields("reusable-templates", template).payload), { name: "Drill" });
assert.deepEqual(
  JSON.parse(restoreLocalFields("reusable-templates", { payload: '{"name":"New"}' }, template).payload),
  { name: "New", attachments: "local file" }
);
assert.throws(() => cloudFields("reusable-templates", { payload: "[]" }), /invalid/);
assert.throws(() => restoreLocalFields("reusable-templates", { payload: "{}" }, { payload: "null" }), /invalid/);
assert.equal(stableJson({ b: 2, a: 1 }), stableJson({ a: 1, b: 2 }));
assert.throws(() => stableJson({ a: undefined }), /JSON values/);
assert.throws(() => stableJson(Number.NaN), /JSON values/);

assert.equal(decideSync("a", undefined, undefined), "upload");
assert.equal(decideSync(null, "a", undefined), "download");
assert.equal(decideSync("a", "b", undefined), "conflict");
assert.equal(decideSync("a", null, undefined), "conflict");
assert.equal(decideSync("a", "a", undefined), "none");
assert.equal(decideSync("new", "old", "old"), "upload");
assert.equal(decideSync("old", "new", "old"), "download");
assert.equal(decideSync(null, "new", "old"), "conflict");
assert.equal(decideSync("new", null, "old"), "conflict");
assert.equal(decideSync(null, null, "old"), "none");
assert.throws(() => decideSync("a", undefined, "a"), /missing/);

async function engineTests() {
  const key = { collection: "records", id: "one" };
  let localValue = "initial";
  let baseline;
  let cloud;
  let beforeWrite;
  let beforeApply;
  const local = {
    keys: async () => [key],
    read: async () => localValue,
    baseline: async () => baseline,
    acknowledge: async record => { baseline = record; },
    applyIfUnchanged: async (expected, record) => {
      if (beforeApply) await beforeApply();
      if (localValue !== expected) return false;
      localValue = record.value;
      baseline = record;
      return true;
    },
  };
  const remote = {
    keys: async () => cloud ? [key] : [],
    read: async () => cloud,
    write: async (_, revision, value) => {
      if (beforeWrite) await beforeWrite();
      if ((cloud?.revision ?? 0) !== revision) return { applied: false, record: cloud };
      cloud = { key, revision: revision + 1, value };
      return { applied: true, record: cloud };
    },
  };
  const engine = new CloudSyncEngine(local, remote);

  assert.deepEqual(await engine.sync(), []);
  assert.equal(cloud.value, "initial");
  assert.equal(baseline.revision, 1);
  localValue = "local edit";
  cloud = { key, revision: 2, value: "remote edit" };
  let conflicts = await engine.sync();
  assert.equal(conflicts.length, 1);
  assert.equal(localValue, "local edit");
  assert.equal(cloud.value, "remote edit");
  await engine.resolve(conflicts[0], "local");
  assert.equal(cloud.value, "local edit");
  assert.equal(baseline.revision, 3);

  localValue = null;
  cloud = { key, revision: 4, value: "other edit" };
  conflicts = await engine.sync();
  assert.equal(conflicts.length, 1);
  await engine.resolve(conflicts[0], "remote");
  assert.equal(localValue, "other edit");
  assert.equal(baseline.revision, 4);

  cloud = { key, revision: 5, value: "next remote" };
  beforeApply = async () => {
    beforeApply = undefined;
    localValue = "edit during download";
  };
  conflicts = await engine.sync();
  assert.equal(conflicts.length, 1);
  assert.equal(localValue, "edit during download");
  cloud = { key, revision: 6, value: "newer remote" };
  await assert.rejects(engine.resolve(conflicts[0], "remote"), /changed/);

  localValue = baseline.value;
  await engine.sync();
  localValue = "edit while uploading";
  beforeWrite = async () => {
    beforeWrite = undefined;
    localValue = "second local edit";
  };
  await engine.sync();
  assert.equal(cloud.value, "edit while uploading");
  await engine.sync();
  assert.equal(cloud.value, "second local edit");

  localValue = "third local edit";
  beforeWrite = async () => {
    beforeWrite = undefined;
    cloud = { key, revision: cloud.revision + 1, value: "simultaneous cloud edit" };
  };
  conflicts = await engine.sync();
  assert.equal(conflicts.length, 1);
  assert.equal(localValue, "third local edit");
  assert.equal(cloud.value, "simultaneous cloud edit");

  cloud = undefined;
  await assert.rejects(engine.sync(), /missing/);
}

async function workerTests() {
  const keys = ["first", "second"].map(id => ({ collection: "records", id }));
  let release;
  const pendingWrite = new Promise(resolve => { release = resolve; });
  let secondStarted;
  const started = new Promise(resolve => { secondStarted = resolve; });
  const local = {
    keys: async () => keys,
    read: async () => "local",
    baseline: async () => undefined,
    acknowledge: async () => undefined,
    applyIfUnchanged: async () => true,
  };
  const remote = {
    keys: async () => [],
    read: async () => undefined,
    write: async key => {
      if (key.id === "first") throw new Error("offline");
      secondStarted();
      await pendingWrite;
      return { applied: true, record: { key, value: "local", revision: 1 } };
    },
  };
  const engine = new CloudSyncEngine(local, remote);
  const operation = engine.sync();
  await started;
  await assert.rejects(engine.sync(), /already in progress/);
  release();
  await assert.rejects(operation, /offline/);
}

Promise.resolve().then(engineTests).then(workerTests).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
