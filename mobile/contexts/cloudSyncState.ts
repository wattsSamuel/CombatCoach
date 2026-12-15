import { createContext, useContext } from "react";
import type { SyncConflict } from "../utils/cloudSyncEngine";

export type CloudSyncContextValue = {
  ready: boolean;
  email?: string;
  connected: boolean;
  syncing: boolean;
  error: string;
  message: string;
  conflicts: SyncConflict[];
  revision: number;
  sendLink: (email: string) => Promise<void>;
  completeLink: (code: string) => Promise<void>;
  connect: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolve: (conflict: SyncConflict, choice: "local" | "remote") => Promise<void>;
  signOut: () => Promise<void>;
  prepareForWipe: () => Promise<void>;
  finishWipe: () => Promise<void>;
};

export const CloudSyncContext = createContext<CloudSyncContextValue | undefined>(undefined);

export function useCloudSync() {
  return useContext(CloudSyncContext);
}
