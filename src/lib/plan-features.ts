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
    'AI Advisor',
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

/** Owner-facing names for the API's feature gate keys (servixos-api FEATURE_PLAN_MAP). */
const FEATURE_LABELS: Record<string, string> = {
  'jobs.manage': 'Jobs',
  'invoices.manage': 'Invoices',
  'clients.manage': 'Clients',
  'ai.business-setup': 'AI business setup',
  'ai.insights': 'AI insights',
  'ai.suggestions': 'AI suggestions',
  'ai.guidance': 'AI guidance',
  'ai.priorities': 'AI priorities',
  'ai.learning': 'AI learning tips',
  'support.center': 'Support center',
  'clients.export': 'Client export',
  'clients.messaging': 'Client messaging',
  'jobs.contracts': 'Job contracts',
  'invoices.pdf': 'Invoice PDFs',
  'invoices.send': 'Sending invoices',
  'employees.manage': 'Team members',
  'time-tracking.all': 'Time tracking',
  'schedules.all': 'Schedules',
  'tasks.all': 'Tasks',
  'team.messaging': 'Team messaging',
  'ai.pricing-assistant': 'AI pricing assistant',
  'ai.contract-generator': 'AI contract generator',
  'analytics.revenue': 'Revenue analytics',
  'analytics.traffic': 'Website traffic analytics',
  'files.all': 'Files',
  'contracts.all': 'Contracts',
  'activity-logs.view': 'Activity logs',
  'roles.custom': 'Custom roles',
  'website.custom-domain': 'Custom website domain',
  'ai.advisor': 'AI advisor',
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

export const featureLabel = (key: string) => FEATURE_LABELS[key] ?? humanizeFeatureKey(key);

/** Features in `currentFeatures` that `target` doesn't include, as labels. O(n + m) via a Set. */
export function getLostFeatures(currentFeatures: string[], target: SubscriptionPlan): string[] {
  const kept = new Set(target.features);
  return [...new Set(currentFeatures.filter((key) => !kept.has(key)).map(featureLabel))];
}

export type LimitKey = keyof SubscriptionPlan['limits'];

const LIMIT_LABELS: [LimitKey, string][] = [
  ['maxClients', 'Clients'],
  ['maxJobsPerMonth', 'Jobs per month'],
  ['maxInvoicesPerMonth', 'Invoices per month'],
  ['maxEmployees', 'Team members'],
  ['maxAiSuggestions', 'AI suggestions'],
];

export interface ReducedLimit {
  key: LimitKey;
  label: string;
  /** -1 means unlimited. */
  from: number;
  to: number;
}

// The API stores "unlimited" as -1.
const isUnlimited = (limit: number) => limit < 0;
export const limitText = (limit: number) => (isUnlimited(limit) ? 'unlimited' : String(limit));

/** Limits that get lower moving from `current` to `target`. */
export function getReducedLimits(current: SubscriptionPlan, target: SubscriptionPlan): ReducedLimit[] {
  return LIMIT_LABELS.flatMap(([key, label]) => {
    const from = current.limits[key];
    const to = target.limits[key];
    const reduced = !isUnlimited(to) && (isUnlimited(from) || to < from);
    return reduced ? [{ key, label, from, to }] : [];
  });
}
