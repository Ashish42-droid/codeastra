import { BriefWorkbench } from '@/components/brief-workbench';
import { SAMPLE_QUALITY_COMPARISONS } from '@/lib/examples';

export default function Page() {
  return <BriefWorkbench comparisons={SAMPLE_QUALITY_COMPARISONS} />;
}
