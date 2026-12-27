import type { SubscriptionPlan } from '@/lib/api-client';
import type { useT, useTp } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';

type T = ReturnType<typeof useT>;
type Tp = ReturnType<typeof useTp>;

/**
 * Plan highlights shown on pricing cards, keyed by plan slug.
 * Keep in sync with the marketing site (servixos-website/src/content/home.ts → `pricingPlans`)
 * so the website and the in-app Settings show the same list.
 */
const PLAN_HIGHLIGHTS: Record<string, TranslationKey[]> = {
  starter: [
    'planFeatures.hl_setup',
    'planFeatures.hl_jobs10',
    'planFeatures.hl_inv10',
    'planFeatures.hl_cli10',
    'planFeatures.hl_insights',
    'planFeatures.hl_sugg5',
    'planFeatures.hl_team1',
    'planFeatures.hl_support',
  ],
  growth: [
    'planFeatures.hl_allStarter',
    'planFeatures.hl_sugg50',
    'planFeatures.hl_pricing',
    'planFeatures.hl_contracts',
    'planFeatures.hl_advisor',
    'planFeatures.hl_jobs50',
    'planFeatures.hl_inv50',
    'planFeatures.hl_cli50',
    'planFeatures.hl_team10',
  ],
  pro: [
    'planFeatures.hl_allGrowth',
    'planFeatures.hl_suggUnl',
    'planFeatures.hl_jobsUnl',
    'planFeatures.hl_invUnl',
    'planFeatures.hl_cliUnl',
    'planFeatures.hl_teamUnl',
  ],
};

/** Owner-facing names for the API's feature gate keys (servixos-api FEATURE_PLAN_MAP). */
const FEATURE_LABELS: Record<string, TranslationKey> = {
  'jobs.manage': 'planFeatures.f_jobs_manage',
  'invoices.manage': 'planFeatures.f_invoices_manage',
  'clients.manage': 'planFeatures.f_clients_manage',
  'ai.business-setup': 'planFeatures.f_ai_business_setup',
  'ai.insights': 'planFeatures.f_ai_insights',
  'ai.suggestions': 'planFeatures.f_ai_suggestions',
  'ai.guidance': 'planFeatures.f_ai_guidance',
  'ai.priorities': 'planFeatures.f_ai_priorities',
  'ai.learning': 'planFeatures.f_ai_learning',
  'support.center': 'planFeatures.f_support_center',
  'clients.export': 'planFeatures.f_clients_export',
  'clients.messaging': 'planFeatures.f_clients_messaging',
  'jobs.contracts': 'planFeatures.f_jobs_contracts',
  'invoices.pdf': 'planFeatures.f_invoices_pdf',
  'invoices.send': 'planFeatures.f_invoices_send',
  'employees.manage': 'planFeatures.f_employees_manage',
  'time-tracking.all': 'planFeatures.f_time_tracking_all',
  'schedules.all': 'planFeatures.f_schedules_all',
  'tasks.all': 'planFeatures.f_tasks_all',
  'team.messaging': 'planFeatures.f_team_messaging',
  'ai.pricing-assistant': 'planFeatures.f_ai_pricing_assistant',
  'ai.contract-generator': 'planFeatures.f_ai_contract_generator',
  'analytics.revenue': 'planFeatures.f_analytics_revenue',
  'analytics.traffic': 'planFeatures.f_analytics_traffic',
  'files.all': 'planFeatures.f_files_all',
  'contracts.all': 'planFeatures.f_contracts_all',
  'activity-logs.view': 'planFeatures.f_activity_logs_view',
  'roles.custom': 'planFeatures.f_roles_custom',
  'website.custom-domain': 'planFeatures.f_website_custom_domain',
  'ai.advisor': 'planFeatures.f_ai_advisor',
};

/** "ai.business-setup" → "AI Business Setup". */
const humanizeFeatureKey = (key: string) =>
  key
    .split(/[.-]/)
    .map((word) => (word === 'ai' ? 'AI' : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');

/** "1,200 AI credits / month", read from the plan's limits; null when the API doesn't send it. */
export function aiCreditsText(plan: SubscriptionPlan, tp: Tp): string | null {
  const credits = plan.limits.aiCreditsPerMonth;
  return credits == null ? null : tp('plans.aiCredits', credits);
}

/**
 * The marketing highlights for known plans, or a readable list from the API's feature keys
 * otherwise, with the plan's monthly AI credits second, as on the website's pricing cards.
 */
export function getPlanHighlights(plan: SubscriptionPlan, t: T, tp: Tp): string[] {
  const credits = aiCreditsText(plan, tp);
  const withCredits = (items: string[]) =>
    credits ? [...items.slice(0, 1), credits, ...items.slice(1)] : items;

  const highlights = PLAN_HIGHLIGHTS[plan.slug.toLowerCase()];
  if (highlights) return withCredits(highlights.map((key) => t(key)));

  const { maxClients } = plan.limits;
  return withCredits([
    ...plan.features.map((key) => featureLabel(key, t)),
    maxClients === -1
      ? t('planFeatures.unlimitedClients')
      : t('planFeatures.upToClients', { count: maxClients }),
  ]);
}

/** A feature gate key's owner-facing name in the app language. */
export const featureLabel = (key: string, t: T) => {
  const labelKey = FEATURE_LABELS[key];
  return labelKey ? t(labelKey) : humanizeFeatureKey(key);
};

/** Features in `currentFeatures` that `target` doesn't include, as labels. O(n + m) via a Set. */
export function getLostFeatures(
  currentFeatures: string[],
  target: SubscriptionPlan,
  t: T
): string[] {
  const kept = new Set(target.features);
  return [
    ...new Set(currentFeatures.filter((key) => !kept.has(key)).map((key) => featureLabel(key, t))),
  ];
}

export type LimitKey = keyof SubscriptionPlan['limits'];

const LIMIT_LABELS: [LimitKey, TranslationKey][] = [
  ['maxClients', 'planFeatures.lim_maxClients'],
  ['maxJobsPerMonth', 'planFeatures.lim_maxJobsPerMonth'],
  ['maxInvoicesPerMonth', 'planFeatures.lim_maxInvoicesPerMonth'],
  ['maxEmployees', 'planFeatures.lim_maxEmployees'],
  ['maxAiSuggestions', 'planFeatures.lim_maxAiSuggestions'],
  ['aiCreditsPerMonth', 'planFeatures.lim_aiCreditsPerMonth'],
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
export const limitText = (limit: number, t: T) =>
  isUnlimited(limit) ? t('planFeatures.unlimited') : String(limit);

/** Limits that get lower moving from `current` to `target`. */
export function getReducedLimits(
  current: SubscriptionPlan,
  target: SubscriptionPlan,
  t: T
): ReducedLimit[] {
  return LIMIT_LABELS.flatMap(([key, label]) => {
    const from = current.limits[key];
    const to = target.limits[key];
    // Limits newer than the API response (e.g. aiCreditsPerMonth) can be missing.
    if (from == null || to == null) return [];
    const reduced = !isUnlimited(to) && (isUnlimited(from) || to < from);
    return reduced ? [{ key, label: t(label), from, to }] : [];
  });
}
