import type { ClientQuestion, OptionChartSpec } from '../api/brief-contract';

const FALLBACK_CUSTOM_CHART: OptionChartSpec = {
  chartKey: 'custom_clarification',
  title: 'Suggested clear answer templates',
  helperTip: 'Use concrete numbers, calendar dates, or named deliverables.',
  customTemplate: 'Confirmed detail: [Specify exact scope, date, or ownership]',
  presets: [
    {
      id: 'custom-scope',
      label: 'Confirmed Deliverable List',
      hint: 'Name exact pages, screens, or outputs included',
      templateText: 'Included deliverables: Home, Pricing, Contact form, and deployment on Vercel',
    },
    {
      id: 'custom-date',
      label: 'Confirmed Target Date',
      hint: 'Specify an exact calendar deadline',
      templateText: 'Target launch date is 2026-08-15',
    },
    {
      id: 'custom-owner',
      label: 'Confirmed Responsibility',
      hint: 'Clarify whether client or builder owns the item',
      templateText: 'Client will provide all final copy, logo, and photos before kickoff',
    },
    {
      id: 'custom-exclusion',
      label: 'Explicit v1 Exclusion',
      hint: 'Lock what stays outside v1 scope cleanly',
      templateText: 'Out of scope for v1: native mobile apps and multilingual translation',
    },
    {
      id: 'custom-acceptance',
      label: 'Confirmed Acceptance Check',
      hint: 'Define the concrete check that marks this item finished',
      templateText:
        'Done when staging link passes client walkthrough and zero console errors appear',
    },
  ],
};

export function getQuestionOptionChart(question: ClientQuestion): OptionChartSpec {
  return question.optionChart ?? FALLBACK_CUSTOM_CHART;
}
