import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL (or POSTGRES_URL) must be set to run migrations.');
  }

  const sql = neon(connectionString);
  const drizzleDir = path.resolve(process.cwd(), 'drizzle');

  await sql.query(`
    CREATE TABLE IF NOT EXISTS __migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(drizzleDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = (await sql.query(`SELECT filename FROM __migrations`)) as Array<{
    filename: string;
  }>;
  const applied = new Set(appliedRows.map((r) => r.filename));

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`Skipping already applied migration: ${file}`);
      continue;
    }

    const fullPath = path.join(drizzleDir, file);
    const rawSql = fs.readFileSync(fullPath, 'utf8');
    console.log(`Applying migration: ${file}`);

    // Split top-level SQL statements cleanly on semicolon + newline
    const statements = rawSql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    for (const stmt of statements) {
      await sql.query(stmt);
    }

    await sql.query(`INSERT INTO __migrations (filename) VALUES ($1)`, [file]);
    console.log(`Applied migration: ${file}`);
  }

  console.log('Migrations complete.');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
