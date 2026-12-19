import { list, remove, save } from "../repositories/records";

const MAX_ENTRIES = 50;

export function describeError(error: unknown) {
  const redact = (value: string) => value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:bearer\s+)?[A-Za-z0-9_-]{24,}\.?[A-Za-z0-9_-]*\b/gi, "[token]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, "[phone]")
    .slice(0, 2000);
  if (error instanceof Error) return { message: redact(error.message), stack: redact(error.stack ?? "") };
  return { message: redact(String(error)), stack: "" };
}

// Keeps a capped local log and forwards to an optional reporter (e.g. Sentry) set via setReporter.
let reporter: ((error: unknown, source: string) => void) | undefined;
export function setReporter(next: typeof reporter) {
  reporter = next;
}

export async function logError(error: unknown, source: string) {
  try {
    reporter?.(error, source);
    const { message, stack } = describeError(error);
    await save("error-log", { source, message, stack, at: new Date().toISOString() });
    const rows = await list("error-log");
    for (const row of rows.slice(MAX_ENTRIES)) await remove("error-log", row.id);
  } catch {
    // Logging must never throw.
  }
}

export async function readErrorLog() {
  return (await list("error-log")).map((row) => row.fields);
}

export async function clearErrorLog() {
  for (const row of await list("error-log")) await remove("error-log", row.id);
}

export function formatErrorLog(entries: Array<Record<string, string>>) {
  return entries.map((e) => `${e.at} [${e.source}] ${e.message}\n${e.stack}`).join("\n\n");
}

type GlobalErrorUtils = {
  getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

export function installGlobalHandlers() {
  const utils = (globalThis as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    void logError(error, isFatal ? "fatal" : "js");
    previous(error, isFatal);
  });
}
