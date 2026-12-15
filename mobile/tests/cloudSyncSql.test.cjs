const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

async function main() {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA public, auth TO authenticated, anon;
      INSERT INTO auth.users VALUES
        ('00000000-0000-0000-0000-000000000001'),
        ('00000000-0000-0000-0000-000000000002');
    `);
    await db.exec(readFileSync(join(__dirname, "..", "..", "backend", "cloud-sync.sql"), "utf8"));
    await db.exec("SET ROLE authenticated");
    const setUser = id => db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [id]);
    const write = (expected, value) => db.query(
      "SELECT public.write_coach_sync_record('records', 'sample', $1, $2::jsonb) AS result",
      [expected, value]
    ).then(result => result.rows[0].result);
    const first = "00000000-0000-0000-0000-000000000001";
    const second = "00000000-0000-0000-0000-000000000002";
    await setUser(first);
    assert.deepEqual(await write(0, '{"name":"first"}'), {
      applied: true, revision: 1, document: { name: "first" },
    });
    assert.deepEqual(await write(0, '{"name":"overwrite"}'), {
      applied: false, revision: 1, document: { name: "first" },
    });
    await assert.rejects(db.exec(
      "UPDATE public.coach_sync_records SET document = '{}' WHERE record_id = 'sample'"
    ), /permission denied/i);
    await setUser(second);
    assert.equal((await db.query("SELECT * FROM public.coach_sync_records")).rows.length, 0);
    assert.equal((await db.query("SELECT * FROM public.list_coach_sync_records()")).rows.length, 0);
    assert.equal((await write(0, '{"name":"second"}')).revision, 1);
    await setUser(first);
    assert.equal((await db.query("SELECT document FROM public.coach_sync_records")).rows[0].document.name, "first");
    assert.equal((await write(1, null)).revision, 2);
    assert.deepEqual((await db.query("SELECT * FROM public.list_coach_sync_records()")).rows, [
      { collection: "records", record_id: "sample", revision: 2, document: null },
    ]);
    assert.equal((await write(1, '{"name":"stale"}')).applied, false);
    await db.exec(`
      RESET ROLE;
      INSERT INTO public.coach_sync_records(owner_id, collection, record_id, revision, document)
      SELECT '00000000-0000-0000-0000-000000000001', 'records',
        'extra-' || lpad(number::text, 3, '0'), 1, '{}'
      FROM generate_series(1, 105) AS number;
      SET ROLE authenticated;
    `);
    const firstPage = await db.query("SELECT * FROM public.list_coach_sync_records()");
    assert.equal(firstPage.rows.length, 100);
    const last = firstPage.rows[firstPage.rows.length - 1];
    const secondPage = await db.query(
      "SELECT * FROM public.list_coach_sync_records($1, $2)",
      [last.collection, last.record_id]
    );
    assert.equal(secondPage.rows.length, 6);
    assert.equal(secondPage.rows[secondPage.rows.length - 1].record_id, "sample");
    await db.exec("RESET ROLE; SET ROLE anon");
    await assert.rejects(db.exec("SELECT * FROM public.coach_sync_records"), /permission denied/i);
    await assert.rejects(write(0, "{}"), /permission denied/i);
  } finally {
    await db.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
