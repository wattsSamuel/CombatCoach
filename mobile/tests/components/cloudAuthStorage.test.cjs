const { webcrypto } = require("node:crypto");

const mockValues = new Map();
let mockGeneration = 0;
const mockCreateClient = jest.fn(() => ({}));
const mockSet = jest.fn(async (key, value) => { mockValues.set(key, value); });
jest.mock("@supabase/supabase-js", () => ({ createClient: (...args) => mockCreateClient(...args) }));
jest.mock("react-native-url-polyfill/auto", () => ({}));
jest.mock("expo-crypto", () => ({ randomUUID: () => `generation-${++mockGeneration}` }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: async key => mockValues.get(key) ?? null,
  setItemAsync: (...args) => mockSet(...args),
  deleteItemAsync: async key => { mockValues.delete(key); },
}));

const { getCloudClient, createSyncClient } = require("../../services/supabase");
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
const originalUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const originalKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

beforeAll(() => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  process.env.EXPO_PUBLIC_SUPABASE_URL = "https://project-ref.supabase.co";
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test-key";
});

afterAll(() => {
  if (originalCrypto) Object.defineProperty(globalThis, "crypto", originalCrypto);
  else delete globalThis.crypto;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
});

it("stores long Unicode sessions securely and preserves the previous session after a failed write", async () => {
  await getCloudClient();
  const storage = mockCreateClient.mock.calls[0][2].auth.storage;
  const original = "session😀".repeat(300);
  await storage.setItem("test-session", original);
  expect(await storage.getItem("test-session")).toBe(original);
  mockSet.mockImplementationOnce(async () => { throw new Error("storage full"); });
  await expect(storage.setItem("test-session", "replacement")).rejects.toThrow("storage full");
  expect(await storage.getItem("test-session")).toBe(original);
  await storage.removeItem("test-session");
  expect(await storage.getItem("test-session")).toBeNull();
});

it("pins the verified access token to the sync transport", () => {
  createSyncClient("fixed-test-token");
  const options = mockCreateClient.mock.calls[mockCreateClient.mock.calls.length - 1][2];
  expect(options.global.headers.Authorization).toBe("Bearer fixed-test-token");
  expect(options.auth.persistSession).toBe(false);
});
