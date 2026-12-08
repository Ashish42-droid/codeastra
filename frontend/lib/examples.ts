export interface RequestExample {
  id: 'vague' | 'partial' | 'detailed';
  label: string;
  hint: string;
  text: string;
}

export interface SampleQualityBaseline {
  id: 'vague' | 'partial' | 'detailed';
  label: string;
  text: string;
  confirmed: number;
  total: number;
  vagueCount: number;
  questionCount: number;
  confirmedQuotes: string[];
}

export const REQUEST_EXAMPLES: readonly RequestExample[] = [
  {
    id: 'vague',
    label: 'Vague (Demo)',
    hint: '0 confirmed decisions, 2 vague words',
    text: 'Build a modern website quickly',
  },
  {
    id: 'partial',
    label: 'Messy chat',
    hint: 'Mixed facts, urgency, budget & URL',
    text: 'hey team u free?? need a landing page for my gym!! maybe 3 sections with signup form and whatsapp button. idk about logo yet maybe my cousin will send. budget around $1200 pls do asap next week if possible reference https://ironclub.example.com',
  },
  {
    id: 'detailed',
    label: 'Detailed brief',
    hint: 'Clear dates, budget, assets & ownership',
    text: 'We need a 5 pages Next.js marketing website hosted on Vercel for our B2B dental clinics audience. Features: pricing table, appointment request form, and blog index. Client will provide all text copy and product photos by June 10. Target launch date is 2026-06-30. Budget is $3500 with 2 revision rounds included. Payment is 50% deposit upfront and 50% on launch, with full Git repo ownership transferred to us. Done when all 5 pages match approved Figma layouts and Lighthouse accessibility passes 95.',
  },
];

export const SAMPLE_QUALITY_COMPARISONS: readonly SampleQualityBaseline[] = [
  {
    id: 'vague',
    label: 'Vague (Demo)',
    text: 'Build a modern website quickly',
    confirmed: 0,
    total: 10,
    vagueCount: 2,
    questionCount: 8,
    confirmedQuotes: ['website'],
  },
  {
    id: 'partial',
    label: 'Messy chat',
    text: 'hey team u free?? need a landing page for my gym!! maybe 3 sections with signup form and whatsapp button. idk about logo yet maybe my cousin will send. budget around $1200 pls do asap next week if possible reference https://ironclub.example.com',
    confirmed: 2,
    total: 10,
    vagueCount: 1,
    questionCount: 8,
    confirmedQuotes: ['landing page', '3 sections', '$1200', 'https://ironclub.example.com'],
  },
  {
    id: 'detailed',
    label: 'Detailed brief',
    text: 'We need a 5 pages Next.js marketing website hosted on Vercel for our B2B dental clinics audience. Features: pricing table, appointment request form, and blog index. Client will provide all text copy and product photos by June 10. Target launch date is 2026-06-30. Budget is $3500 with 2 revision rounds included. Payment is 50% deposit upfront and 50% on launch, with full Git repo ownership transferred to us. Done when all 5 pages match approved Figma layouts and Lighthouse accessibility passes 95.',
    confirmed: 6,
    total: 10,
    vagueCount: 0,
    questionCount: 4,
    confirmedQuotes: [
      '5 pages',
      'Next.js',
      'website',
      'Vercel',
      'blog',
      'Client will provide all text copy and product photos',
      'by June 10',
      '2026-06-30',
      '$3500',
      '2 revision',
    ],
  },
];
