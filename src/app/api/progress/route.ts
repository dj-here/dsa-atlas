import { NextResponse } from 'next/server';
import { getPublicProgressStats } from '@/lib/catalog-queries';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const stats = await getPublicProgressStats();
    return NextResponse.json(stats);
  } catch (err) {
    console.error('GET /api/progress failed:', err);
    return NextResponse.json({ error: 'Failed to load generation progress' }, { status: 500 });
  }
}
