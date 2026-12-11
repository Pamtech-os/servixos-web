import type { SubscriptionPlan } from '@/lib/api-client';

/**
 * Plan highlights shown on pricing cards, keyed by plan slug.
 * Keep in sync with the marketing site (servixos-website/src/content/home.ts → `pricingPlans`)
 * so the website and the in-app Settings show the same list.
 */
const PLAN_HIGHLIGHTS: Record<string, string[]> = {
  starter: [
    'AI Business Setup',
    'Jobs Management (up to 10)',
    'Invoicing (up to 10)',
    'Client Management (up to 10)',
    'AI Insights',
    'AI Suggestions (up to 5)',
    'Team Members (1)',
    'Support Center',
  ],
  growth: [
    'Everything in Starter +',
    'AI Suggestions (up to 50)',
    'AI Pricing Assistant',
    'AI Contract Generator',
    'Invoicing (up to 50)',
    'Client Management (up to 50)',
    'Team Members (up to 10)',
  ],
  pro: [
    'Everything in Growth +',
    'AI Suggestions (unlimited)',
    'Invoicing (unlimited)',
    'Client Management (unlimited)',
    'Team Members (unlimited)',
  ],
};

/** "ai.business-setup" → "AI Business Setup". */
const humanizeFeatureKey = (key: string) =>
  key
    .split(/[.-]/)
    .map((word) => (word === 'ai' ? 'AI' : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');

/** The marketing highlights for known plans; a readable list from the API's feature keys otherwise. */
export function getPlanHighlights(plan: SubscriptionPlan): string[] {
  const highlights = PLAN_HIGHLIGHTS[plan.slug.toLowerCase()];
  if (highlights) return highlights;

  const { maxClients } = plan.limits;
  return [
    ...plan.features.map(humanizeFeatureKey),
    maxClients === -1 ? 'Unlimited clients' : `Up to ${maxClients} clients`,
  ];
}
