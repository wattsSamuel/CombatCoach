import { getDatabase } from '../database/database';
import { Combo, CustomTechnique } from './comboRepository';
import { Entry, Kind } from './records';
import { markRecordsChanged } from '../utils/recordRevision';

// Permanently removes every local record, combo and draft.
export async function clearAllData() {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM coach_records');
    await db.runAsync('DELETE FROM combos');
    await db.runAsync('DELETE FROM sessions');
    await db.runAsync('DELETE FROM combo_builder_drafts');
    await db.runAsync('DELETE FROM custom_techniques');
    await db.runAsync('DELETE FROM cloud_sync_reminders');
    await db.runAsync('DELETE FROM cloud_sync_baselines');
    await db.runAsync('DELETE FROM cloud_sync_owner');
  });
  markRecordsChanged();
}

export async function mergeBackupData(
  combos: Combo[],
  records: { kind: Kind; entry: Entry }[],
  customTechniques: CustomTechnique[] = []
) {
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    for (const combo of combos) {
      await db.runAsync(
        `INSERT INTO combos
          (id, name, techniques, notes, difficulty, style, favourite,
           tags, stance, tempo, equipment, confidence, useCount, lastUsedAt, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          techniques=excluded.techniques,
          notes=excluded.notes,
          difficulty=excluded.difficulty,
          style=excluded.style,
          favourite=excluded.favourite,
          tags=excluded.tags,
          stance=excluded.stance,
          tempo=excluded.tempo,
          equipment=excluded.equipment,
          confidence=excluded.confidence,
          useCount=excluded.useCount,
          lastUsedAt=excluded.lastUsedAt,
          createdAt=excluded.createdAt`,
        [
          combo.id,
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
          combo.createdAt,
        ]
      );
    }

    for (const technique of customTechniques) {
      await db.runAsync(
        `INSERT INTO custom_techniques
          (id, name, category, styles, createdAt)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          category=excluded.category,
          styles=excluded.styles,
          createdAt=excluded.createdAt`,
        [
          technique.id,
          technique.name,
          technique.category,
          JSON.stringify(technique.styles),
          technique.createdAt,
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
  markRecordsChanged();

  return {
    comboCount: combos.length,
    customTechniqueCount: customTechniques.length,
    recordCount: records.length,
  };
}
