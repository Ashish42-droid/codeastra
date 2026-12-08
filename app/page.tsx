import { BriefWorkbench } from '@/components/brief-workbench';
import type { QualityComparisonItem } from '@/components/quality-comparison-panel';
import { REQUEST_EXAMPLES } from '@/lib/client/examples';
import { runDeterministicPipeline } from '@/lib/pipeline';

export default function HomePage() {
  const comparisons: QualityComparisonItem[] = REQUEST_EXAMPLES.map((example) => {
    const result = runDeterministicPipeline(example.text);
    return {
      id: example.id,
      label: example.label,
      text: example.text,
      confirmed: result.ok ? result.response.clarity.confirmed : 0,
      total: result.ok ? result.response.clarity.total : 10,
      vagueCount: result.ok ? result.response.vagueTerms.length : 0,
      questionCount: result.ok ? result.response.questions.length : 0,
      confirmedQuotes: result.ok
        ? Array.from(
            new Set(
              result.response.items
                .filter((i) => i.label === 'Confirmed' && i.quote)
                .map((i) => i.quote!),
            ),
          )
        : [],
    };
  });

  return <BriefWorkbench comparisons={comparisons} />;
}
