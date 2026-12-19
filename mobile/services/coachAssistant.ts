import { getCloudClient } from "./supabase";
import { list } from "../repositories/records";
import { readUserAiApiKey } from "./aiCredentials";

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
  const response = await client.functions.invoke("coach-assistant", {
    body: { ...task, apiKey },
  });
  if (response.error) throw response.error;
  const result: unknown = response.data;
  if (!result || typeof result !== "object") {
    throw new Error("The coach assistant returned an invalid response.");
  }
  return result as CoachAssistantResult;
}
