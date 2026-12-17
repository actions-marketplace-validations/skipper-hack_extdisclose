import type { Category, Confidence } from '../categories.js';

export interface SdkRule {
  id: string;
  name: string;
  /** Who receives the data, as shown in the privacy policy. */
  vendor: string;
  kind: 'analytics' | 'error-tracking' | 'session-replay' | 'backend' | 'payments' | 'ai';
  categories: Category[];
  /** Categories that apply only in some setups; reported as low-confidence "review". */
  maybe?: Category[];
  confidence: Confidence;
  /** npm module names; an entry ending in "/" matches as a prefix. */
  modules: string[];
  /** Global identifiers the SDK's snippet defines. */
  globals: string[];
  /** Endpoint domains; subdomains match too. */
  domains: string[];
  explanation: string;
}

const UA: Category = 'User activity';
const WC: Category = 'Website content';
const WH: Category = 'Web history';
const PII: Category = 'Personally identifiable information';
const FIN: Category = 'Financial and payment information';
const AUTH: Category = 'Authentication information';

export const SDKS: SdkRule[] = [
  {
    id: 'google-analytics',
    name: 'Google Analytics',
    vendor: 'Google LLC (Google Analytics)',
    kind: 'analytics',
    categories: [UA],
    maybe: [WH],
    confidence: 'high',
    modules: ['react-ga4', 'react-ga', 'ga-4-react', 'universal-analytics', '@analytics/google-analytics'],
    globals: ['gtag'],
    domains: ['google-analytics.com', 'googletagmanager.com', 'analytics.google.com'],
    explanation: 'Sends usage events (page views, clicks, custom events) to Google Analytics.',
  },
  {
    id: 'sentry',
    name: 'Sentry',
    vendor: 'Functional Software, Inc. (Sentry)',
    kind: 'error-tracking',
    categories: [UA],
    maybe: [WC],
    confidence: 'high',
    modules: ['@sentry/'],
    globals: ['Sentry'],
    domains: ['sentry.io'],
    explanation:
      'Sends error reports with breadcrumbs (user actions). Reports can include page URLs or content.',
  },
  {
    id: 'posthog',
    name: 'PostHog',
    vendor: 'PostHog, Inc.',
    kind: 'analytics',
    categories: [UA],
    maybe: [WH, WC],
    confidence: 'high',
    modules: ['posthog-js'],
    globals: ['posthog'],
    domains: ['posthog.com'],
    explanation:
      'Sends product analytics events. Autocapture and session recording can include URLs and page content.',
  },
  {
    id: 'mixpanel',
    name: 'Mixpanel',
    vendor: 'Mixpanel, Inc.',
    kind: 'analytics',
    categories: [UA],
    confidence: 'high',
    modules: ['mixpanel-browser', 'mixpanel'],
    globals: ['mixpanel'],
    domains: ['mixpanel.com'],
    explanation: 'Sends product analytics events to Mixpanel.',
  },
  {
    id: 'amplitude',
    name: 'Amplitude',
    vendor: 'Amplitude, Inc.',
    kind: 'analytics',
    categories: [UA],
    confidence: 'high',
    modules: ['@amplitude/', 'amplitude-js'],
    globals: ['amplitude'],
    domains: ['amplitude.com'],
    explanation: 'Sends product analytics events to Amplitude.',
  },
  {
    id: 'segment',
    name: 'Segment',
    vendor: 'Twilio Inc. (Segment)',
    kind: 'analytics',
    categories: [UA],
    confidence: 'high',
    modules: ['@segment/', 'analytics-node'],
    globals: [],
    domains: ['segment.io', 'segment.com'],
    explanation: 'Sends analytics events to Segment, which can forward them to other tools.',
  },
  {
    id: 'firebase-analytics',
    name: 'Firebase Analytics',
    vendor: 'Google LLC (Firebase)',
    kind: 'analytics',
    categories: [UA],
    confidence: 'high',
    modules: ['firebase/analytics', '@firebase/analytics'],
    globals: [],
    domains: ['firebaselogging.googleapis.com', 'firebaseinstallations.googleapis.com'],
    explanation: 'Sends usage events to Google Analytics for Firebase.',
  },
  {
    id: 'firebase-auth',
    name: 'Firebase Authentication',
    vendor: 'Google LLC (Firebase)',
    kind: 'backend',
    categories: [AUTH, PII],
    confidence: 'high',
    modules: ['firebase/auth', '@firebase/auth'],
    globals: [],
    domains: ['identitytoolkit.googleapis.com', 'securetoken.googleapis.com'],
    explanation: 'Signs users in; handles credentials, tokens and usually the email address.',
  },
  {
    id: 'firestore',
    name: 'Firebase (Firestore / Realtime Database)',
    vendor: 'Google LLC (Firebase)',
    kind: 'backend',
    categories: [],
    confidence: 'medium',
    modules: ['firebase/firestore', '@firebase/firestore', 'firebase/database', '@firebase/database'],
    globals: [],
    domains: ['firestore.googleapis.com', 'firebaseio.com'],
    explanation: 'Stores whatever your code writes. Tick the categories of the data you save there.',
  },
  {
    id: 'supabase',
    name: 'Supabase',
    vendor: 'Supabase, Inc.',
    kind: 'backend',
    categories: [],
    maybe: [AUTH, PII],
    confidence: 'medium',
    modules: ['@supabase/'],
    globals: [],
    domains: ['supabase.co', 'supabase.in'],
    explanation:
      'Database and auth backend; it stores whatever your code writes. Tick the categories you save.',
  },
  {
    id: 'logrocket',
    name: 'LogRocket',
    vendor: 'LogRocket, Inc.',
    kind: 'session-replay',
    categories: [UA, WC],
    confidence: 'high',
    modules: ['logrocket'],
    globals: ['LogRocket'],
    domains: ['logrocket.io', 'logrocket.com', 'lr-ingest.io', 'lr-in.com'],
    explanation: 'Session replay: records clicks, input and what is on screen.',
  },
  {
    id: 'hotjar',
    name: 'Hotjar',
    vendor: 'Hotjar Ltd.',
    kind: 'session-replay',
    categories: [UA, WC],
    confidence: 'high',
    modules: ['@hotjar/browser'],
    globals: ['hj'],
    domains: ['hotjar.com', 'hotjar.io'],
    explanation: 'Heatmaps and session recordings: records clicks, scrolls and what is on screen.',
  },
  {
    id: 'bugsnag',
    name: 'Bugsnag',
    vendor: 'SmartBear Software (Bugsnag)',
    kind: 'error-tracking',
    categories: [UA],
    maybe: [WC],
    confidence: 'high',
    modules: ['@bugsnag/'],
    globals: ['Bugsnag'],
    domains: ['bugsnag.com'],
    explanation: 'Sends error reports with breadcrumbs (user actions).',
  },
  {
    id: 'datadog-rum',
    name: 'Datadog RUM',
    vendor: 'Datadog, Inc.',
    kind: 'error-tracking',
    categories: [UA],
    maybe: [WC, WH],
    confidence: 'high',
    modules: ['@datadog/browser-rum', '@datadog/browser-logs'],
    globals: ['DD_RUM', 'DD_LOGS'],
    domains: ['datadoghq.com', 'datadoghq.eu', 'browser-intake-datadoghq.com'],
    explanation: 'Real user monitoring: sends interactions, errors and view URLs to Datadog.',
  },
  {
    id: 'stripe',
    name: 'Stripe',
    vendor: 'Stripe, Inc.',
    kind: 'payments',
    categories: [FIN, PII],
    confidence: 'high',
    modules: ['@stripe/stripe-js', 'stripe'],
    globals: ['Stripe'],
    domains: ['stripe.com', 'stripe.network'],
    explanation: 'Processes payments: card details, billing name and email go to Stripe.',
  },
  {
    id: 'paddle',
    name: 'Paddle',
    vendor: 'Paddle.com Market Ltd.',
    kind: 'payments',
    categories: [FIN, PII],
    confidence: 'high',
    modules: ['@paddle/paddle-js'],
    globals: ['Paddle'],
    domains: ['paddle.com'],
    explanation: 'Processes payments: card details, billing name and email go to Paddle.',
  },
  {
    id: 'extensionpay',
    name: 'ExtensionPay',
    vendor: 'ExtensionPay',
    kind: 'payments',
    categories: [FIN, PII],
    confidence: 'high',
    modules: ['extpay'],
    globals: ['ExtPay'],
    domains: ['extensionpay.com'],
    explanation:
      'Handles payments and logins; the user’s email and payment status go to ExtensionPay (via Stripe).',
  },
  {
    id: 'openai',
    name: 'OpenAI API',
    vendor: 'OpenAI, L.L.C.',
    kind: 'ai',
    categories: [WC],
    confidence: 'medium',
    modules: ['openai'],
    globals: [],
    domains: ['api.openai.com'],
    explanation: 'Sends text to an AI provider. If that text comes from web pages, this is Website content.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic API',
    vendor: 'Anthropic, PBC',
    kind: 'ai',
    categories: [WC],
    confidence: 'medium',
    modules: ['@anthropic-ai/sdk'],
    globals: [],
    domains: ['api.anthropic.com'],
    explanation: 'Sends text to an AI provider. If that text comes from web pages, this is Website content.',
  },
  {
    id: 'gemini',
    name: 'Google Gemini API',
    vendor: 'Google LLC (Gemini API)',
    kind: 'ai',
    categories: [WC],
    confidence: 'medium',
    modules: ['@google/generative-ai', '@google/genai'],
    globals: [],
    domains: ['generativelanguage.googleapis.com'],
    explanation: 'Sends text to an AI provider. If that text comes from web pages, this is Website content.',
  },
];

export const sdkByModule = (source: string): SdkRule | undefined =>
  SDKS.find((s) =>
    s.modules.some((m) =>
      m.endsWith('/') ? source.startsWith(m) : source === m || source.startsWith(m + '/'),
    ),
  );

export const sdkByDomain = (host: string): SdkRule | undefined =>
  SDKS.find((s) => s.domains.some((d) => host === d || host.endsWith('.' + d)));

export const sdkByGlobal = (name: string): SdkRule | undefined => SDKS.find((s) => s.globals.includes(name));
