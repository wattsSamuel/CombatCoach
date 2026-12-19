import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, Platform, Text, View } from "react-native";
import * as Linking from "expo-linking";
import { usePathname } from "expo-router";
import type { Session } from "@supabase/supabase-js";

import { bindCloudOwner, cloudOwner, cloudSyncRepository } from "../repositories/cloudSyncRepository";
import { createSyncClient, cloudRedirect, getCloudClient, getCloudProjectUrl } from "../services/supabase";
import { supabaseSyncStore } from "../services/supabaseSync";
import { CloudSyncEngine, SyncConflict } from "../utils/cloudSyncEngine";
import { rebuildCloudReminders } from "../utils/cloudSyncReminders";
import { syncDailySummaries } from "../utils/dailySummary";
import { useFeedback } from "./FeedbackContext";
import { useTimer } from "./TimerContext";
import { CloudSyncContext, CloudSyncContextValue } from "./cloudSyncState";

function messageOf(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return String(error);
}

export function CloudSyncProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [connected, setConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [revision, setRevision] = useState(0);
  const sessionRef = useRef<Session | null>(null);
  const connectedRef = useRef(false);
  const active = useRef<Promise<unknown> | undefined>(undefined);
  const linking = useRef<Promise<void> | undefined>(undefined);
  const blocked = useRef(false);
  const sessionSequence = useRef(0);
  const handledLink = useRef<string | null>(null);
  const authCodes = useRef(new Map<string, Promise<void>>());
  const pathname = usePathname();
  const url = Linking.useLinkingURL();
  const feedback = useFeedback();
  const { running: timerRunning } = useTimer();

  const report = useCallback((cause: unknown) => {
    const text = messageOf(cause);
    setError(text);
    feedback({ message: `Cloud sync: ${text}`, tone: "error" });
  }, [feedback]);

  const updateSession = useCallback(async (next: Session | null, force = false) => {
    const sequence = ++sessionSequence.current;
    const previous = sessionRef.current;
    sessionRef.current = next;
    setSession(next);
    if (!force && previous?.user.id === next?.user.id) {
      setReady(true);
      return;
    }
    connectedRef.current = false;
    setConnected(false);
    setConflicts([]);
    if (next) {
      const owner = await cloudOwner();
      if (sequence !== sessionSequence.current) return;
      const linked = owner?.owner_id === next.user.id && owner.project_url === getCloudProjectUrl();
      connectedRef.current = linked;
      setConnected(linked);
      if (owner && !linked) {
        setError("This device is linked to a different cloud account. Sign in to that account or delete this device's data before switching.");
      } else {
        setError("");
      }
    }
    if (sequence === sessionSequence.current) setReady(true);
  }, []);

  const completeLink = useCallback((code: string): Promise<void> => {
    if (!code) return Promise.reject(new Error("The sign-in link is invalid or expired."));
    const pending = authCodes.current.get(code);
    if (pending) return pending;
    setError("");
    const operation = getCloudClient().then(async client => {
      const result = await client.auth.exchangeCodeForSession(code);
      if (result.error) throw result.error;
      setMessage("Signed in. Check Cloud sync in Settings.");
    }).catch(cause => {
      authCodes.current.delete(code);
      report(cause);
      throw cause;
    });
    authCodes.current.set(code, operation);
    return operation;
  }, [report]);

  useEffect(() => {
    if (Platform.OS === "web") {
      setReady(true);
      return;
    }
    let activeEffect = true;
    let unsubscribe: (() => void) | undefined;
    void getCloudClient().then(client => {
      if (!activeEffect) return;
      const result = client.auth.onAuthStateChange((_event, next) => {
        void updateSession(next).catch(cause => {
          setReady(true);
          report(cause);
        });
      });
      unsubscribe = () => result.data.subscription.unsubscribe();
    }).catch(cause => {
      if (activeEffect) {
        setReady(true);
        setError(messageOf(cause));
      }
    });
    return () => {
      activeEffect = false;
      unsubscribe?.();
    };
  }, [report, updateSession]);

  useEffect(() => {
    if (!url || handledLink.current === url) return;
    const parsed = Linking.parse(url);
    if (parsed.scheme !== "com.srlwatts.mobile" || parsed.hostname !== "auth" || parsed.path !== "callback") return;
    handledLink.current = url;
    const code = parsed.queryParams?.code;
    if (typeof code !== "string" || !code) {
      report(new Error("The sign-in link is invalid or expired. Request a new link."));
      return;
    }
    void completeLink(code).catch(() => undefined);
  }, [completeLink, report, url]);

  const run = useCallback(async <T,>(operation: (engine: CloudSyncEngine) => Promise<T>): Promise<T> => {
    if (blocked.current) throw new Error("Cloud sync is paused.");
    if (active.current) throw new Error("A sync operation is already in progress.");
    const current = sessionRef.current;
    if (!current || !connectedRef.current) throw new Error("Connect this device to your cloud account first.");
    setSyncing(true);
    setError("");
    setMessage("");
    const work = (async () => {
      const client = await getCloudClient();
      const { data, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session || data.session.user.id !== current.user.id) {
        throw new Error("Your cloud session changed. Sign in again.");
      }
      const verified = await client.auth.getUser(data.session.access_token);
      if (verified.error) throw verified.error;
      if (verified.data.user?.id !== current.user.id) {
        throw new Error("The cloud account could not be verified.");
      }
      const owner = await cloudOwner();
      if (!owner || owner.owner_id !== current.user.id || owner.project_url !== getCloudProjectUrl()) {
        throw new Error("This device is not connected to this cloud account.");
      }
      const engine = new CloudSyncEngine(
        cloudSyncRepository,
        supabaseSyncStore(createSyncClient(data.session.access_token), current.user.id)
      );
      const result = await operation(engine);
      await rebuildCloudReminders();
      await syncDailySummaries();
      return result;
    })();
    active.current = work;
    try {
      return await work;
    } catch (cause) {
      report(cause);
      throw cause;
    } finally {
      active.current = undefined;
      setSyncing(false);
      setRevision(value => value + 1);
    }
  }, [report]);

  const syncNow = useCallback(async () => {
    const ownerId = sessionRef.current?.user.id;
    const found = await run(engine => engine.sync());
    if (!ownerId || sessionRef.current?.user.id !== ownerId || !connectedRef.current) return;
    setConflicts(found);
    setMessage(found.length ? `${found.length} conflict${found.length === 1 ? "" : "s"} need review.` : "Sync complete.");
    if (found.length) feedback({ message: "Cloud sync needs your review in Settings.", tone: "neutral" });
  }, [feedback, run]);

  const connect = useCallback(async () => {
    if (blocked.current) throw new Error("Cloud sync is paused while device data is being deleted.");
    if (linking.current || active.current) throw new Error("A cloud operation is already in progress.");
    const current = sessionRef.current;
    if (!current) throw new Error("Sign in before connecting this device.");
    const operation = (async () => {
      const client = await getCloudClient();
      const verified = await client.auth.getUser(current.access_token);
      if (verified.error) throw verified.error;
      if (verified.data.user?.id !== current.user.id) throw new Error("The cloud account could not be verified.");
      if (blocked.current || sessionRef.current?.user.id !== current.user.id) {
        throw new Error("The cloud session changed. Try connecting again.");
      }
      await bindCloudOwner(current.user.id, getCloudProjectUrl());
    })();
    linking.current = operation;
    try {
      await operation;
    } finally {
      linking.current = undefined;
    }
    if (blocked.current) throw new Error("Cloud sync is paused while device data is being deleted.");
    connectedRef.current = true;
    setConnected(true);
    await syncNow();
  }, [syncNow]);

  const resolve = useCallback(async (conflict: SyncConflict, choice: "local" | "remote") => {
    const ownerId = sessionRef.current?.user.id;
    await run(engine => engine.resolve(conflict, choice));
    if (!ownerId || sessionRef.current?.user.id !== ownerId || !connectedRef.current) return;
    setConflicts(current => current.filter(item =>
      item.key.collection !== conflict.key.collection || item.key.id !== conflict.key.id
    ));
    setMessage("Conflict resolved.");
  }, [run]);

  const signOut = useCallback(async () => {
    blocked.current = true;
    try {
      if (linking.current) await linking.current;
      if (active.current) {
        try {
          await active.current;
        } catch (cause) {
          report(cause);
        }
      }
      const client = await getCloudClient();
      const result = await client.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      connectedRef.current = false;
      setConnected(false);
      setMessage("Signed out. Cloud data was not deleted.");
    } finally {
      blocked.current = false;
    }
  }, [report]);

  const prepareForWipe = useCallback(async () => {
    blocked.current = true;
    if (linking.current) {
      try {
        await linking.current;
      } catch (cause) {
        report(cause);
      }
    }
    if (active.current) {
      try {
        await active.current;
      } catch (cause) {
        report(cause);
      }
    }
    connectedRef.current = false;
    setConnected(false);
    setConflicts([]);
    try {
      const client = await getCloudClient();
      const result = await client.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
    } catch (cause) {
      report(new Error(`Local cloud credentials were not cleared: ${messageOf(cause)}`));
    }
  }, [report]);

  const finishWipe = useCallback(async () => {
    try {
      await updateSession(sessionRef.current, true);
    } finally {
      blocked.current = false;
    }
  }, [updateSession]);

  const sendLink = useCallback(async (address: string) => {
    if (blocked.current) throw new Error("Cloud sync is paused while device data is being deleted.");
    const email = address.trim();
    if (!email || !email.includes("@")) throw new Error("Enter a valid email address.");
    const client = await getCloudClient();
    const { error: signInError } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: cloudRedirect },
    });
    if (signInError) throw signInError;
    setError("");
    setMessage("Check your email and open the sign-in link on this device.");
  }, []);

  useEffect(() => {
    if (pathname !== "/" || !connected || !session || timerRunning) return;
    const trigger = () => {
      if (!active.current && !blocked.current && AppState.currentState === "active") {
        void syncNow().catch(() => undefined);
      }
    };
    trigger();
    const interval = setInterval(trigger, 120000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") trigger();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [connected, pathname, session, syncNow, timerRunning]);

  const value: CloudSyncContextValue = {
    ready, email: session?.user.email, connected, syncing, error, message, conflicts, revision,
    sendLink, completeLink, connect, syncNow, resolve, signOut, prepareForWipe, finishWipe,
  };

  return (
    <CloudSyncContext.Provider value={value}>
      {children}
      <Modal visible={syncing} transparent animationType="fade" onRequestClose={() => undefined}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text accessibilityLiveRegion="polite" style={{ color: "#FFFFFF", marginTop: 16 }}>
            Syncing coaching data…
          </Text>
        </View>
      </Modal>
    </CloudSyncContext.Provider>
  );
}

