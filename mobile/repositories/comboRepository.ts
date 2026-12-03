import * as Crypto from "expo-crypto";
import { getDatabase } from "../database/database";

export interface Combo {
  id: string;
  name: string;
  techniques: string[];
  notes: string;
  difficulty: string;
  style: string;
  favourite: number;
  createdAt: string;
}

type ComboRow = Omit<Combo, "techniques"> & {
  techniques: string;
};

export async function saveCombo(
  name: string,
  techniques: string[],
  notes: string,
  difficulty: string,
  style: string
) {
  const db = await getDatabase();

  const id = Crypto.randomUUID();

  await db.runAsync(
    `INSERT INTO combos
      (id, name, techniques, notes,
       difficulty, favourite, createdAt, style)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      JSON.stringify(techniques),
      notes,
      difficulty,
      0,
      new Date().toISOString(),
      style,
    ]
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
  await db.runAsync('UPDATE combos SET name=?, techniques=?, notes=?, difficulty=?, style=?, favourite=? WHERE id=?', [combo.name,JSON.stringify(combo.techniques),combo.notes,combo.difficulty,combo.style,combo.favourite,combo.id]);
}
