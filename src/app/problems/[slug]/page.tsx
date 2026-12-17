import { notFound } from 'next/navigation';
import { ProblemDetailClient } from '@/components/ProblemDetailClient';
import { getProblemBySlug } from '@/lib/catalog-queries';

export const dynamic = 'force-dynamic';

export default async function ProblemDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { problem, prev, next } = await getProblemBySlug(slug);

  if (!problem) {
    notFound();
  }

  return <ProblemDetailClient problem={problem} prev={prev} next={next} />;
}
