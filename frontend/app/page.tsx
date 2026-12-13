import { BriefWorkbench } from '@/components/workbench/brief-workbench';
import { SAMPLE_QUALITY_COMPARISONS } from '@/lib/import/examples';

export default function Page() {
  return <BriefWorkbench comparisons={SAMPLE_QUALITY_COMPARISONS} />;
}
