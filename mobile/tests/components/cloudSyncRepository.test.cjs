const { DatabaseSync } = require("node:sqlite");
let mockDatabase;
const mockCancelReminder = jest.fn().mockResolvedValue(undefined);
const mockScheduleBooking = jest.fn().mockResolvedValue("new-id");
const mockScheduleClass = jest.fn().mockResolvedValue("new-class-id");
const mockDb = {
  async runAsync(sql, args = []) {
    return mockDatabase.prepare(sql).run(...args);
  },
  async getFirstAsync(sql, args = []) {
    return mockDatabase.prepare(sql).get(...args);
  },
  async getAllAsync(sql, args = []) {
    return mockDatabase.prepare(sql).all(...args);
  },
  async withExclusiveTransactionAsync(action) {
    mockDatabase.exec("BEGIN");
    try {
      await action(mockDb);
      mockDatabase.exec("COMMIT");
    } catch (error) {
      mockDatabase.exec("ROLLBACK");
      throw error;
    }
  },
};

jest.mock("../../database/database", () => ({ getDatabase: async () => mockDb }));
jest.mock("../../utils/bookingReminders", () => ({
  cancelBookingReminder: (...args) => mockCancelReminder(...args),
  scheduleOneHourReminder: (...args) => mockScheduleBooking(...args),
  scheduleClassReminder: (...args) => mockScheduleClass(...args),
}));
const {
  bindCloudOwner,
  cloudOwner,
  cloudSyncRepository,
} = require("../../repositories/cloudSyncRepository");
const { stableJson } = require("../../utils/cloudSync");
const { CloudSyncEngine } = require("../../utils/cloudSyncEngine");
const { rebuildCloudReminders } = require("../../utils/cloudSyncReminders");

function newDatabase() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE coach_records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL, createdAt TEXT NOT NULL);
    CREATE TABLE combos (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, techniques TEXT NOT NULL, notes TEXT, difficulty TEXT, style TEXT,
      favourite INTEGER NOT NULL DEFAULT 0, tags TEXT, stance TEXT, tempo TEXT, equipment TEXT, confidence INTEGER,
      useCount INTEGER NOT NULL DEFAULT 0, lastUsedAt TEXT, createdAt TEXT NOT NULL
    );
    CREATE TABLE custom_techniques (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, styles TEXT NOT NULL, createdAt TEXT NOT NULL);
    CREATE TABLE combo_builder_drafts (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updatedAt TEXT NOT NULL);
    CREATE TABLE cloud_sync_owner (singleton INTEGER PRIMARY KEY, owner_id TEXT NOT NULL, project_url TEXT NOT NULL);
    CREATE TABLE cloud_sync_baselines (collection TEXT NOT NULL, record_id TEXT NOT NULL, revision INTEGER NOT NULL, document TEXT, PRIMARY KEY(collection, record_id));
    CREATE TABLE cloud_sync_reminders (record_id TEXT PRIMARY KEY, old_notification_id TEXT);
  `);
  return db;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDatabase = newDatabase();
});

afterEach(() => mockDatabase.close());

it("preserves device-only media and queues reminder changes atomically", async () => {
  const key = { collection: "records", id: "booking" };
  const fields = {
    client: "Test", date: "2030-01-01", time: "09:00", attachments: "local-only", notificationId: "old-id",
  };
  mockDatabase.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)").run("booking", "bookings", JSON.stringify(fields), "created");
  const before = await cloudSyncRepository.read(key);
  expect(before).not.toContain("local-only");
  expect(before).not.toContain("old-id");
  const value = stableJson({
    kind: "bookings", createdAt: "created", fields: { client: "Test", date: "2030-01-01", time: "10:00" },
  });
  expect(await cloudSyncRepository.applyIfUnchanged(before, { key, revision: 1, value })).toBe(true);
  const row = mockDatabase.prepare("SELECT payload FROM coach_records WHERE id = 'booking'").get();
  expect(JSON.parse(String(row?.payload))).toEqual({
    client: "Test", date: "2030-01-01", time: "10:00", attachments: "local-only",
  });
  expect(mockDatabase.prepare("SELECT old_notification_id FROM cloud_sync_reminders").get()?.old_notification_id).toBe("old-id");
  expect((await cloudSyncRepository.baseline(key))?.value).toBe(value);
  await rebuildCloudReminders();
  expect(mockCancelReminder).toHaveBeenCalledWith("old-id");
  expect(mockScheduleBooking).toHaveBeenCalledWith(expect.objectContaining({ time: "10:00" }));
  const updated = mockDatabase.prepare("SELECT payload FROM coach_records WHERE id = 'booking'").get();
  expect(JSON.parse(String(updated?.payload)).notificationId).toBe("new-id");
  expect(mockDatabase.prepare("SELECT * FROM cloud_sync_reminders").all()).toHaveLength(0);
});

it("preserves an unchanged reminder and cancels it when a cloud deletion arrives", async () => {
  const key = { collection: "records", id: "booking" };
  const fields = { client: "Test", date: "2030-01-01", time: "09:00", notificationId: "old-id" };
  mockDatabase.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)").run("booking", "bookings", JSON.stringify(fields), "created");
  const before = await cloudSyncRepository.read(key);
  const value = stableJson({
    kind: "bookings", createdAt: "created",
    fields: { client: "Test", date: "2030-01-01", time: "09:00", notes: "Updated" },
  });
  expect(await cloudSyncRepository.applyIfUnchanged(before, { key, revision: 1, value })).toBe(true);
  expect(mockDatabase.prepare("SELECT * FROM cloud_sync_reminders").all()).toHaveLength(0);
  expect(await cloudSyncRepository.applyIfUnchanged(value, { key, revision: 2, value: null })).toBe(true);
  await rebuildCloudReminders();
  expect(mockCancelReminder).toHaveBeenCalledWith("old-id");
  expect(mockScheduleBooking).not.toHaveBeenCalled();
});

it("does not overwrite a booking edited while its reminder is being scheduled", async () => {
  const fields = { client: "Test", date: "2030-01-01", time: "09:00" };
  mockDatabase.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)").run("booking", "bookings", JSON.stringify(fields), "created");
  mockDatabase.prepare("INSERT INTO cloud_sync_reminders VALUES (?, ?)").run("booking", "old-id");
  mockScheduleBooking.mockImplementationOnce(async () => {
    mockDatabase.prepare("UPDATE coach_records SET payload = ? WHERE id = ?")
      .run(JSON.stringify({ ...fields, time: "10:00" }), "booking");
    return "stale-id";
  });
  await rebuildCloudReminders();
  expect(mockCancelReminder).toHaveBeenCalledWith("old-id");
  expect(mockCancelReminder).toHaveBeenCalledWith("stale-id");
  expect(mockDatabase.prepare("SELECT * FROM cloud_sync_reminders").all()).toHaveLength(1);
  expect(JSON.parse(String(mockDatabase.prepare("SELECT payload FROM coach_records").get().payload)).time).toBe("10:00");
  await rebuildCloudReminders();
  expect(mockDatabase.prepare("SELECT * FROM cloud_sync_reminders").all()).toHaveLength(0);
});

it("does not overwrite a local edit made while the cloud record was in flight", async () => {
  const key = { collection: "records", id: "student" };
  mockDatabase.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)").run("student", "students", '{"name":"Old"}', "created");
  const before = await cloudSyncRepository.read(key);
  mockDatabase.prepare("UPDATE coach_records SET payload = ? WHERE id = ?").run('{"name":"Local edit"}', "student");
  const value = stableJson({ kind: "students", createdAt: "created", fields: { name: "Cloud edit" } });
  expect(await cloudSyncRepository.applyIfUnchanged(before, { key, revision: 1, value })).toBe(false);
  expect((await cloudSyncRepository.read(key))).toContain("Local edit");
  expect(await cloudSyncRepository.baseline(key)).toBeUndefined();
});

it("prevents changing record types and connecting a different cloud account", async () => {
  const key = { collection: "records", id: "same" };
  mockDatabase.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)").run("same", "students", '{"name":"Test"}', "created");
  const before = await cloudSyncRepository.read(key);
  const value = stableJson({ kind: "classes", createdAt: "created", fields: {} });
  await expect(cloudSyncRepository.applyIfUnchanged(before, { key, revision: 1, value })).rejects.toThrow("another record type");
  expect(await cloudSyncRepository.baseline(key)).toBeUndefined();
  await bindCloudOwner("coach-one", "https://project.example");
  await expect(bindCloudOwner("coach-two", "https://project.example")).rejects.toThrow("another account");
  await expect(bindCloudOwner("coach-one", "https://other.example")).rejects.toThrow("another account");
  expect((await cloudOwner())?.owner_id).toBe("coach-one");
});

it("syncs two devices without losing simultaneous offline edits", async () => {
  const first = mockDatabase;
  const second = newDatabase();
  const records = new Map();
  const keyOf = key => JSON.stringify([key.collection, key.id]);
  const remote = {
    keys: async () => [...records.values()].map(item => item.key),
    read: async key => records.get(keyOf(key)),
    write: async (key, revision, value) => {
      const current = records.get(keyOf(key));
      if ((current?.revision ?? 0) !== revision) return { applied: false, record: current };
      const record = { key, revision: revision + 1, value };
      records.set(keyOf(key), record);
      return { applied: true, record };
    },
  };
  try {
    first.prepare("INSERT INTO coach_records VALUES (?, ?, ?, ?)")
      .run("student", "students", '{"name":"Original","attachments":"device-only"}', "created");
    const engine = new CloudSyncEngine(cloudSyncRepository, remote);
    expect(await engine.sync()).toEqual([]);
    expect([...records.values()][0].value).not.toContain("device-only");
    mockDatabase = second;
    expect(await engine.sync()).toEqual([]);
    expect((await cloudSyncRepository.read({ collection: "records", id: "student" }))).toContain("Original");
    first.prepare("UPDATE coach_records SET payload = ? WHERE id = ?")
      .run('{"name":"First edit","attachments":"device-only"}', "student");
    second.prepare("UPDATE coach_records SET payload = ? WHERE id = ?")
      .run('{"name":"Second edit"}', "student");
    mockDatabase = first;
    expect(await engine.sync()).toEqual([]);
    mockDatabase = second;
    const conflicts = await engine.sync();
    expect(conflicts).toHaveLength(1);
    expect(JSON.parse(String(second.prepare("SELECT payload FROM coach_records").get().payload)).name).toBe("Second edit");
    await engine.resolve(conflicts[0], "remote");
    expect(JSON.parse(String(second.prepare("SELECT payload FROM coach_records").get().payload)).name).toBe("First edit");
    expect(JSON.parse(String(first.prepare("SELECT payload FROM coach_records").get().payload)).attachments).toBe("device-only");
  } finally {
    second.close();
    mockDatabase = first;
  }
});
