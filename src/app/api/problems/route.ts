import { NextResponse, type NextRequest } from 'next/server';
import { getCatalogPage } from '@/lib/catalog-queries';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const rawNumbers = searchParams.get('numbers');
    const numbers = rawNumbers
      ? rawNumbers
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
      : undefined;

    const result = await getCatalogPage({
      q: searchParams.get('q') ?? undefined,
      difficulty: searchParams.get('difficulty') ?? undefined,
      topic: searchParams.get('topic') ?? undefined,
      pattern: searchParams.get('pattern') ?? undefined,
      status: searchParams.get('status') ?? undefined,
      numbers,
      page: Number(searchParams.get('page') ?? 1),
      limit: Number(searchParams.get('limit') ?? 25),
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('GET /api/problems failed:', err);
    return NextResponse.json({ error: 'Failed to load problems' }, { status: 500 });
  }
}
