import { runDeterministicPipeline } from '@/backend/pipeline';
import type { QualityComparisonItem } from '@/frontend/components/quality-comparison-panel';
import { REQUEST_EXAMPLES } from '@/frontend/lib/examples';
import { HomePage } from '@/frontend/pages/home';

export default function Page() {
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

  return <HomePage comparisons={comparisons} />;
}
