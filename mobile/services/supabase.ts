import "react-native-url-polyfill/auto";
import "fast-text-encoding";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

type Manifest = { generation: string; count: number };
const queues = new Map<string, Promise<unknown>>();

function serialized<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  queues.set(key, current);
  void current.finally(() => {
    if (queues.get(key) === current) queues.delete(key);
  }).catch(() => undefined);
  return current;
}

async function manifestFor(key: string): Promise<Manifest | undefined> {
  const value = await SecureStore.getItemAsync(key);
  if (!value) return undefined;
  const manifest: unknown = JSON.parse(value);
  if (!manifest || typeof manifest !== "object" || !("generation" in manifest) ||
      typeof manifest.generation !== "string" || !("count" in manifest) ||
      typeof manifest.count !== "number" || !Number.isInteger(manifest.count) ||
      manifest.count < 0 || manifest.count > 1000) {
    throw new Error("The stored cloud session is invalid.");
  }
  return { generation: manifest.generation, count: manifest.count };
}

async function deleteChunks(key: string, manifest: Manifest) {
  for (let index = 0; index < manifest.count; index++) {
    await SecureStore.deleteItemAsync(`${key}.${manifest.generation}.${index}`);
  }
}

const secureStorage = {
  getItem(key: string) {
    return serialized(key, async () => {
      const manifest = await manifestFor(key);
      if (!manifest) return null;
      const parts: string[] = [];
      for (let index = 0; index < manifest.count; index++) {
        const part = await SecureStore.getItemAsync(`${key}.${manifest.generation}.${index}`);
        if (part === null) throw new Error("The stored cloud session is incomplete.");
        parts.push(part);
      }
      return parts.join("");
    });
  },
  setItem(key: string, value: string) {
    return serialized(key, async () => {
      const previous = await manifestFor(key);
      const generation = Crypto.randomUUID();
      const characters = Array.from(value);
      const chunks: string[] = [];
      for (let index = 0; index < characters.length; index += 400) {
        chunks.push(characters.slice(index, index + 400).join(""));
      }
      if (chunks.length > 1000) throw new Error("The cloud session is too large to store securely.");
      for (let index = 0; index < chunks.length; index++) {
        await SecureStore.setItemAsync(`${key}.${generation}.${index}`, chunks[index]);
      }
      await SecureStore.setItemAsync(key, JSON.stringify({ generation, count: chunks.length }));
      if (previous) await deleteChunks(key, previous);
    });
  },
  removeItem(key: string) {
    return serialized(key, async () => {
      const previous = await manifestFor(key);
      await SecureStore.deleteItemAsync(key);
      if (previous) await deleteChunks(key, previous);
    });
  },
};

async function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const upstream = init?.signal;
  const abort = () => controller.abort();
  if (upstream?.aborted) controller.abort();
  else upstream?.addEventListener("abort", abort);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    upstream?.removeEventListener("abort", abort);
  }
}

async function ensureSecurePkce() {
  if (typeof globalThis.crypto?.getRandomValues !== "function" ||
      typeof globalThis.crypto?.subtle?.digest !== "function") {
    const quickCrypto = await import("react-native-quick-crypto");
    quickCrypto.install();
  }
  if (typeof globalThis.btoa !== "function") {
    const base64 = await import("react-native-quick-base64");
    globalThis.btoa = input => {
      const bytes = Uint8Array.from(input, character => character.charCodeAt(0));
      return base64.fromByteArray(bytes);
    };
  }
  if (typeof TextEncoder === "undefined" || typeof globalThis.crypto?.subtle?.digest !== "function") {
    throw new Error("Secure magic-link sign-in is unavailable in this app build.");
  }
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("abc"));
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") {
    throw new Error("Secure magic-link sign-in failed its cryptography check.");
  }
}

let clientPromise: Promise<SupabaseClient> | undefined;

export function getCloudClient(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = (async () => {
      if (Platform.OS === "web") throw new Error("Cloud sync is available on Android and iOS only.");
      const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
      const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key) throw new Error("Cloud sync is not configured in this build.");
      await ensureSecurePkce();
      return createClient(url, key, {
        global: { fetch: timedFetch },
        auth: {
          storage: secureStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      });
    })().catch(error => {
      clientPromise = undefined;
      throw error;
    });
  }
  return clientPromise;
}

export const cloudRedirect = "com.srlwatts.mobile://auth/callback";

export function getCloudProjectUrl() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("Cloud sync is not configured in this build.");
  return url;
}

export function createSyncClient(accessToken: string) {
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("Cloud sync is not configured in this build.");
  return createClient(getCloudProjectUrl(), key, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
      fetch: timedFetch,
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
