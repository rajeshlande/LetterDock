import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

// Run the actual migration SQL against a pre-feature database, not just a new install.
const source = readFileSync('src/db/index.ts', 'utf8')
const migration = source.match(/await (?:db|\(await getDb\(\)\))\.exec\("(ALTER TABLE records ADD COLUMN IF NOT EXISTS.*?)"\)/s)?.[1]
assert.ok(migration, 'migration exists')
const db = new PGlite()
await db.exec(`CREATE TABLE templates (id TEXT PRIMARY KEY, name TEXT, font_family TEXT DEFAULT 'noto');
 CREATE TABLE records (id TEXT PRIMARY KEY, template_id TEXT, template_name TEXT);
 INSERT INTO templates (id, name) VALUES ('old', 'Old template');`)
await db.exec(migration)
await db.exec(migration) // idempotent on repeat startup
let result = await db.query('SELECT whatsapp_phone_column, whatsapp_message, name FROM templates WHERE id=$1', ['old'])
assert.deepEqual(result.rows[0], { whatsapp_phone_column: 'Phone', whatsapp_message: '', name: 'Old template' })
await db.query('UPDATE templates SET whatsapp_phone_column=$1, whatsapp_message=$2 WHERE id=$3', ['Mobile', 'Hi {{Name}}', 'old'])
result = await db.query('SELECT whatsapp_phone_column, whatsapp_message FROM templates WHERE id=$1', ['old'])
assert.deepEqual(result.rows[0], { whatsapp_phone_column: 'Mobile', whatsapp_message: 'Hi {{Name}}' })
await db.close()
console.log('WhatsApp migration and persistence: PASS')
