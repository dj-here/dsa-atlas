import { Suspense } from 'react';
import { CatalogClient } from '@/components/CatalogClient';
import { getCatalogPage } from '@/lib/catalog-queries';

export const dynamic = 'force-dynamic';

type SearchParamsInput = Promise<{
  q?: string;
  difficulty?: string;
  topic?: string;
  pattern?: string;
  status?: string;
  revision?: string;
  page?: string;
  limit?: string;
}>;

export default async function HomePage({ searchParams }: { searchParams: SearchParamsInput }) {
  const sp = await searchParams;
  const filters = {
    q: sp.q ?? '',
    difficulty: sp.difficulty ?? '',
    topic: sp.topic ?? '',
    pattern: sp.pattern ?? '',
    status: sp.status ?? '',
    revision: sp.revision ?? '',
    page: Math.max(1, Number(sp.page) || 1),
    limit: Math.min(100, Math.max(10, Number(sp.limit) || 25)),
  };

  const initialData = await getCatalogPage(filters);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--fg-muted)]">Loading catalog...</div>}>
      <CatalogClient
        key={JSON.stringify(filters)}
        initialData={initialData}
        initialFilters={filters}
      />
    </Suspense>
  );
}
