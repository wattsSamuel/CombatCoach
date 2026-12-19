import * as Crypto from 'expo-crypto';
import { getDatabase } from '../database/database';
import { markRecordsChanged } from '../utils/recordRevision';
export type Kind = 'students' | 'coaches' | 'classes' | 'class-templates' | 'journal' | 'history' | 'settings' | 'bookings' | 'booking-requests' | 'pt-availability' | 'communications' | 'timer-presets' | 'timer-session' | 'reusable-templates' | 'drills' | 'progress' | 'padwork' | 'packages' | 'gradings' | 'plans' | 'error-log';
export type Fields = Record<string, string>;
export type Entry = { id: string; createdAt: string; fields: Fields };
export async function list(kind: Kind): Promise<Entry[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{id:string;createdAt:string;payload:string}>('SELECT id, createdAt, payload FROM coach_records WHERE kind = ? ORDER BY createdAt DESC', [kind]);
  return rows.map(r => ({id:r.id, createdAt:r.createdAt, fields:JSON.parse(r.payload)}));
}
export async function save(kind: Kind, fields: Fields, id: string = Crypto.randomUUID()) {
  const db = await getDatabase();
  await db.runAsync('INSERT INTO coach_records(id,kind,payload,createdAt) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload WHERE kind=excluded.kind', [id,kind,JSON.stringify(fields),new Date().toISOString()]);
  markRecordsChanged();
  return id;
}
export async function saveMany(kind: Kind, entries: {id:string;fields:Fields}[]) {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const entry of entries) {
      await db.runAsync(
        'INSERT INTO coach_records(id,kind,payload,createdAt) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload WHERE kind=excluded.kind',
        [entry.id,kind,JSON.stringify(entry.fields),new Date().toISOString()]
      );
    }
  });
  markRecordsChanged();
}
export async function completeClass(
  classId: string,
  classFields: Fields,
  historyId: string,
  historyFields: Fields
) {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    const classRecord = await db.getFirstAsync<{kind:string}>(
      'SELECT kind FROM coach_records WHERE id=?',
      [classId]
    );
    if (classRecord?.kind !== 'classes') {
      throw new Error('The class could not be found; no completion history was saved.');
    }

    const historyRecord = await db.getFirstAsync<{kind:string}>(
      'SELECT kind FROM coach_records WHERE id=?',
      [historyId]
    );
    if (historyRecord && historyRecord.kind !== 'history') {
      throw new Error('The class history ID is already used by another record type.');
    }

    await db.runAsync(
      'UPDATE coach_records SET payload=?,createdAt=? WHERE id=? AND kind=?',
      [JSON.stringify(classFields), new Date().toISOString(), classId, 'classes']
    );
    await db.runAsync(
      'INSERT INTO coach_records(id,kind,payload,createdAt) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload WHERE kind=excluded.kind',
      [historyId, 'history', JSON.stringify(historyFields), new Date().toISOString()]
    );
  });
  markRecordsChanged();
}
export async function remove(kind: Kind,id:string) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM coach_records WHERE kind=? AND id=?',[kind,id]);
  markRecordsChanged();
}
export async function settings() {
  const rows = await list('settings');
  return rows[0]?.fields ?? {};
}
