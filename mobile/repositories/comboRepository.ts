import * as Crypto from "expo-crypto";
import { getDatabase } from "../database/database";
import type { CombatStyle } from "../constants/techniques";

export interface Combo {
  id: string;
  name: string;
  techniques: string[];
  notes: string;
  difficulty: string;
  style: string;
  favourite: number;
  tags?: string[];
  stance?: string;
  tempo?: string;
  equipment?: string;
  confidence?: number;
  useCount?: number;
  lastUsedAt?: string;
  createdAt: string;
}

export type ComboBuilderDraft = {
  name: string;
  techniques: string[];
  notes: string;
  difficulty: string;
  style: string;
  tags?: string[];
  stance?: string;
  tempo?: string;
  equipment?: string;
  confidence?: number;
  editingId?: string;
  favoriteTechniques: string[];
  recentTechniques: string[];
};

export type CustomTechnique = {
  id: string;
  name: string;
  category: string;
  styles: CombatStyle[];
  createdAt: string;
};

type CustomTechniqueRow = Omit<CustomTechnique, "styles"> & {
  styles: string;
};

type ComboRow = Omit<Combo, "techniques" | "tags"> & {
  techniques: string;
  tags: string | null;
};

const comboDraftId = "current";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export async function getComboBuilderDraft(): Promise<ComboBuilderDraft | undefined> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM combo_builder_drafts WHERE id = ?",
    [comboDraftId]
  );
  if (!row) return undefined;

  const parsed: unknown = JSON.parse(row.payload);
  // Validate persisted drafts at the boundary because stale app versions may contain partial data.
  if (
    !isRecord(parsed) ||
    typeof parsed.name !== "string" ||
    !isStringArray(parsed.techniques) ||
    typeof parsed.notes !== "string" ||
    typeof parsed.difficulty !== "string" ||
    typeof parsed.style !== "string" ||
    (parsed.tags !== undefined && !isStringArray(parsed.tags)) ||
    (parsed.stance !== undefined && typeof parsed.stance !== "string") ||
    (parsed.tempo !== undefined && typeof parsed.tempo !== "string") ||
    (parsed.equipment !== undefined && typeof parsed.equipment !== "string") ||
    (parsed.confidence !== undefined && typeof parsed.confidence !== "number") ||
    (parsed.editingId !== undefined && typeof parsed.editingId !== "string") ||
    !isStringArray(parsed.favoriteTechniques) ||
    !isStringArray(parsed.recentTechniques)
  ) {
    throw new Error("The saved combo builder draft is invalid.");
  }

  return {
    name: parsed.name,
    techniques: parsed.techniques,
    notes: parsed.notes,
    difficulty: parsed.difficulty,
    style: parsed.style,
    tags: parsed.tags ?? [],
    stance: parsed.stance ?? "Any",
    tempo: parsed.tempo ?? "Technical",
    equipment: parsed.equipment ?? "Any",
    confidence: parsed.confidence ?? 0,
    editingId: parsed.editingId,
    favoriteTechniques: parsed.favoriteTechniques,
    recentTechniques: parsed.recentTechniques,
  };
}

export async function saveComboBuilderDraft(draft: ComboBuilderDraft) {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO combo_builder_drafts (id, payload, updatedAt)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       updatedAt = excluded.updatedAt`,
    [comboDraftId, JSON.stringify(draft), new Date().toISOString()]
  );
}

export async function saveCombo(
  name: string,
  techniques: string[],
  notes: string,
  difficulty: string,
  style: string,
  details: Partial<Pick<Combo, "tags" | "stance" | "tempo" | "equipment" | "confidence">> = {}
) {
  const db = await getDatabase();

  const id = Crypto.randomUUID();

  await db.runAsync(
    `INSERT INTO combos
      (id, name, techniques, notes,
       difficulty, favourite, tags, stance, tempo, equipment, confidence, useCount, lastUsedAt, createdAt, style)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      JSON.stringify(techniques),
      notes,
      difficulty,
      0,
      JSON.stringify(details.tags ?? []),
      details.stance ?? "Any",
      details.tempo ?? "Technical",
      details.equipment ?? "Any",
      details.confidence ?? 0,
      0,
      null,
      new Date().toISOString(),
      style,
    ]
  );

  return id;
}

export async function getCustomTechniques(): Promise<CustomTechnique[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CustomTechniqueRow>(
    "SELECT * FROM custom_techniques ORDER BY name COLLATE NOCASE"
  );

  return rows.map((row) => ({
    ...row,
    styles: JSON.parse(row.styles),
  }));
}

export async function saveCustomTechnique(
  name: string,
  category: string,
  styles: CombatStyle[]
) {
  // Case-insensitive uniqueness prevents visually duplicated custom technique choices.
  const db = await getDatabase();
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM custom_techniques WHERE name = ? COLLATE NOCASE LIMIT 1",
    [name]
  );
  if (existing) throw new Error(`A technique named "${name}" already exists.`);

  const id = Crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO custom_techniques
      (id, name, category, styles, createdAt)
     VALUES (?, ?, ?, ?, ?)`,
    [id, name, category, JSON.stringify(styles), new Date().toISOString()]
  );

  return id;
}

export async function getCombos(): Promise<Combo[]> {
  const db = await getDatabase();

  const rows = await db.getAllAsync<ComboRow>(
    "SELECT * FROM combos ORDER BY createdAt DESC"
  );

  return rows.map((row) => ({
    ...row,
    style: row.style ?? 'All styles',
    tags: parseStringArray(row.tags),
    stance: row.stance ?? 'Any',
    tempo: row.tempo ?? 'Technical',
    equipment: row.equipment ?? 'Any',
    confidence: row.confidence ?? 0,
    useCount: row.useCount ?? 0,
    lastUsedAt: row.lastUsedAt ?? undefined,
    techniques: JSON.parse(row.techniques),
  }));
}

export async function deleteCombo(id: string) {
  const db = await getDatabase();

  await db.runAsync(
    "DELETE FROM combos WHERE id = ?",
    [id]
  );
}
export async function updateCombo(combo: Combo) {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE combos
     SET name=?, techniques=?, notes=?, difficulty=?, style=?, favourite=?,
         tags=?, stance=?, tempo=?, equipment=?, confidence=?, useCount=?, lastUsedAt=?
     WHERE id=?`,
    [
      combo.name,
      JSON.stringify(combo.techniques),
      combo.notes,
      combo.difficulty,
      combo.style,
      combo.favourite,
      JSON.stringify(combo.tags ?? []),
      combo.stance ?? "Any",
      combo.tempo ?? "Technical",
      combo.equipment ?? "Any",
      combo.confidence ?? 0,
      combo.useCount ?? 0,
      combo.lastUsedAt ?? null,
      combo.id,
    ]
  );
}

export async function markComboUsed(id: string) {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE combos SET useCount = COALESCE(useCount, 0) + 1, lastUsedAt = ? WHERE id = ?",
    [new Date().toISOString(), id]
  );
}

function parseStringArray(value: string | null) {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return isStringArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
