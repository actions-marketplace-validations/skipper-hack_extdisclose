/** Chrome Web Store "Privacy practices" data categories, worded as on the dashboard. */
export const CATEGORIES = [
  'Personally identifiable information',
  'Health information',
  'Financial and payment information',
  'Authentication information',
  'Personal communications',
  'Location',
  'Web history',
  'User activity',
  'Website content',
  'Other user data',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_HINTS: Record<Category, string> = {
  'Personally identifiable information':
    'For example: name, address, email address, age, or identification number.',
  'Health information': 'For example: heart rate data, medical history, symptoms, diagnoses, or procedures.',
  'Financial and payment information':
    'For example: transactions, credit card numbers, credit ratings, financial statements, or payment history.',
  'Authentication information':
    'For example: passwords, credentials, security question, or personal identification number (PIN).',
  'Personal communications': 'For example: emails, texts, or chat messages.',
  Location:
    'For example: region, IP address, GPS coordinates, or information about things near the user’s device.',
  'Web history':
    'The list of web pages a user has visited, as well as associated data such as page title and time of visit.',
  'User activity': 'For example: network monitoring, clicks, mouse position, scroll, or keystroke logging.',
  'Website content': 'For example: text, images, sounds, videos, or hyperlinks.',
  'Other user data': 'User data not covered by the categories above. Needs a short written explanation.',
};

/** The three certifications the developer must make. Shown as reminders, never ticked for the user. */
export const CERTIFICATIONS = [
  'I do not sell or transfer user data to third parties, outside of the approved use cases.',
  'I do not use or transfer user data for purposes that are unrelated to my item’s single purpose.',
  'I do not use or transfer user data to determine creditworthiness or for lending purposes.',
] as const;

export type FindingKind = 'permission' | 'api' | 'network' | 'sdk' | 'storage' | 'dom';
export type Confidence = 'high' | 'medium' | 'low';

export interface Finding {
  id: string;
  kind: FindingKind;
  detail: string;
  file: string;
  line: number;
  categories: Category[];
  confidence: Confidence;
  /** True when the data can leave the device (network sink, third-party SDK, chrome.storage.sync). */
  offDevice: boolean;
  explanation: string;
  /** Destination domain for network and SDK findings. */
  domain?: string;
}

const RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };
export const maxConfidence = (a: Confidence, b: Confidence): Confidence => (RANK[a] >= RANK[b] ? a : b);
export const downgrade = (c: Confidence): Confidence => (c === 'high' ? 'medium' : 'low');
export const isCategory = (s: string): s is Category => (CATEGORIES as readonly string[]).includes(s);
export const findCategory = (s: string): Category | undefined =>
  CATEGORIES.find((c) => c.toLowerCase() === s.trim().toLowerCase());
