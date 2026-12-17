import { ProgressCharts } from '@/components/ProgressCharts';
import { getPublicProgressStats } from '@/lib/catalog-queries';

export const dynamic = 'force-dynamic';

export default async function ProgressPage() {
  const data = await getPublicProgressStats();
  return <ProgressCharts data={data} />;
}
