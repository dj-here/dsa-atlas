import { NextResponse } from 'next/server';
import { getSql } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sql = getSql();
    const rows = (await sql.query(`SELECT COUNT(*)::int AS problem_count FROM problems`)) as Array<{
      problem_count: number;
    }>;
    return NextResponse.json({
      ok: true,
      db: 'connected',
      problemCount: rows[0]?.problem_count ?? 0,
    });
  } catch (err) {
    console.error('Healthcheck error:', err);
    return NextResponse.json(
      { ok: false, db: 'unavailable', error: 'Database connection check failed' },
      { status: 503 }
    );
  }
}
