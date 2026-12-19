import { getCloudClient } from "./supabase";
import { list } from "../repositories/records";
import { readUserAiApiKey } from "./aiCredentials";
import { validateSupabasePublicConfig } from "./supabaseConfig";

export type CoachAssistantTask =
  | { type: "class-plan"; className: string; durationMinutes: number; level?: string; goals?: string }
  | { type: "progress-summary"; studentName: string; goals?: string; ratings: string[]; notes: string[] }
  | {
      type: "combo";
      style: string;
      difficulty?: string;
      stance?: string;
      tempo?: string;
      equipment?: string;
      length: number;
      avoidRepeats: boolean;
      availableTechniques: string[];
      goals?: string;
    };

export type CoachAssistantResult = {
  title?: string;
  warmup?: string;
  drills?: string;
  sparring?: string;
  notes?: string;
  summary?: string;
  name?: string;
  techniques?: string[];
};

export async function coachAssistant(task: CoachAssistantTask) {
  const settings = await list("settings");
  const values = (settings.find(row => row.id === "timer-defaults") ?? settings[0])?.fields;
  if (values?.aiAssistEnabled !== "true") {
    throw new Error("Enable the AI coach assistant in Settings before sending a drafting request.");
  }
  const apiKey = await readUserAiApiKey();
  if (!apiKey) {
    throw new Error("Add your OpenAI API key in Settings before using the AI coach assistant.");
  }
  const client = await getCloudClient();
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) {
    throw new Error("Connect and sign in to Cloud sync in Settings before using the coach assistant.");
  }
  const { url, key } = validateSupabasePublicConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  let response: Response;
  try {
    response = await fetch(`${url}/functions/v1/coach-assistant`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${session.data.session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...task, apiKey }),
      signal: controller.signal,
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "AbortError") {
      throw new Error("The AI coach assistant timed out. Try again.");
    }
    throw new Error(`Could not reach the AI coach assistant: ${String(cause)}`);
  } finally {
    clearTimeout(timeout);
  }
  let result: unknown;
  const raw = await response.text();
  try {
    result = raw ? JSON.parse(raw) : undefined;
  } catch {
    result = undefined;
  }
  if (!response.ok) {
    const detail =
      result &&
      typeof result === "object" &&
      "error" in result &&
      typeof result.error === "string"
        ? result.error
        : raw;
    if (response.status === 404) {
      throw new Error("The coach assistant function is not deployed. Run the Deploy Coach Assistant GitHub workflow.");
    }
    if (response.status === 401 && detail.toLowerCase().includes("jwt")) {
      throw new Error("Your cloud session expired. Sign in to Cloud sync again.");
    }
    throw new Error(detail || `AI coach assistant failed with HTTP ${response.status}.`);
  }
  if (!result || typeof result !== "object") {
    throw new Error("The coach assistant returned an invalid response.");
  }
  return result as CoachAssistantResult;
}
