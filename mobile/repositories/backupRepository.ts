import { getDatabase } from '../database/database';
import { Combo } from './comboRepository';
import { Entry, Kind } from './records';

// Permanently removes every local record, combo and draft.
export async function clearAllData() {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM coach_records');
    await db.runAsync('DELETE FROM combos');
    await db.runAsync('DELETE FROM sessions');
    await db.runAsync('DELETE FROM combo_builder_drafts');
  });
}

export async function mergeBackupData(
  combos: Combo[],
  records: Array<{ kind: Kind; entry: Entry }>
) {
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    for (const combo of combos) {
      await db.runAsync(
        `INSERT INTO combos
          (id, name, techniques, notes, difficulty, style, favourite, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          techniques=excluded.techniques,
          notes=excluded.notes,
          difficulty=excluded.difficulty,
          style=excluded.style,
          favourite=excluded.favourite,
          createdAt=excluded.createdAt`,
        [
          combo.id,
          combo.name,
          JSON.stringify(combo.techniques),
          combo.notes,
          combo.difficulty,
          combo.style,
          combo.favourite,
          combo.createdAt,
        ]
      );
    }

    for (const { kind, entry } of records) {
      const current = await db.getFirstAsync<{ kind: string }>(
        'SELECT kind FROM coach_records WHERE id=?',
        [entry.id]
      );
      if (current && current.kind !== kind) {
        throw new Error(`Backup record ID ${entry.id} is already used by another record type.`);
      }

      await db.runAsync(
        `INSERT INTO coach_records(id,kind,payload,createdAt) VALUES(?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET
          payload=excluded.payload,
          createdAt=excluded.createdAt
         WHERE kind=excluded.kind`,
        [entry.id,kind,JSON.stringify(entry.fields),entry.createdAt]
      );
    }
  });

  return { comboCount: combos.length, recordCount: records.length };
}
