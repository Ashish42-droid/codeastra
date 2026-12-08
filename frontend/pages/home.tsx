import { BriefWorkbench } from '@/frontend/components/brief-workbench';
import type { QualityComparisonItem } from '@/frontend/components/quality-comparison-panel';

interface HomePageProps {
  comparisons: readonly QualityComparisonItem[];
}

export function HomePage({ comparisons }: HomePageProps) {
  return <BriefWorkbench comparisons={comparisons} />;
}
