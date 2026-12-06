import * as Crypto from 'expo-crypto';
import { getDatabase } from '../database/database';
export type Kind = 'students' | 'coaches' | 'classes' | 'journal' | 'history' | 'settings' | 'bookings' | 'timer-presets';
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
  return id;
}
export async function saveMany(kind: Kind, entries: Array<{id:string;fields:Fields}>) {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const entry of entries) {
      await db.runAsync(
        'INSERT INTO coach_records(id,kind,payload,createdAt) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload WHERE kind=excluded.kind',
        [entry.id,kind,JSON.stringify(entry.fields),new Date().toISOString()]
      );
    }
  });
}
export async function remove(kind: Kind,id:string) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM coach_records WHERE kind=? AND id=?',[kind,id]);
}
export async function settings() {
  const rows = await list('settings');
  return rows[0]?.fields ?? {};
}
