import type { Category, Confidence } from '../categories.js';

export interface PermissionRule {
  categories: Category[];
  confidence: Confidence;
  /** Why this permission maps to these categories. */
  explanation: string;
  /** Draft text for the dashboard's permission justification field. */
  justification: string;
}

const WH: Category = 'Web history';
const WC: Category = 'Website content';
const AUTH: Category = 'Authentication information';
const PII: Category = 'Personally identifiable information';
const UA: Category = 'User activity';

/**
 * Permission → data categories. The same table maps chrome.<namespace>.* API calls in code,
 * so keys are both manifest permission names and API namespaces.
 */
export const PERMISSIONS: Record<string, PermissionRule> = {
  history: {
    categories: [WH],
    confidence: 'high',
    explanation: 'Reads the browsing history (URLs, titles, visit times).',
    justification: 'Used to read the browsing history so the extension can [describe the feature].',
  },
  topSites: {
    categories: [WH],
    confidence: 'high',
    explanation: 'Reads the most visited sites, which is derived from browsing history.',
    justification: 'Used to show the user’s most visited sites in [describe where].',
  },
  sessions: {
    categories: [WH],
    confidence: 'high',
    explanation: 'Reads recently closed tabs and windows, including their URLs.',
    justification: 'Used to list and restore recently closed tabs and windows.',
  },
  tabs: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Exposes the URL and title of every open tab (page title and URL count as Web history).',
    justification: 'Used to read the URL and title of open tabs so the extension can [describe the feature].',
  },
  webNavigation: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Sees every navigation, including the URL of each page the user visits.',
    justification: 'Used to detect page navigations so the extension can [describe the feature].',
  },
  '<all_urls>': {
    categories: [WH, WC],
    confidence: 'medium',
    explanation: 'Grants access to every website, including page URLs and page content.',
    justification: 'The extension needs to run on any website the user visits to [describe the feature].',
  },
  cookies: {
    categories: [AUTH, PII],
    confidence: 'high',
    explanation: 'Cookies often hold session tokens and identifiers.',
    justification:
      'Used to read [which] cookies on [which sites] so the extension can [describe the feature].',
  },
  identity: {
    categories: [AUTH, PII],
    confidence: 'high',
    explanation: 'Gets OAuth tokens and, with identity.email, the user’s Google account email.',
    justification: 'Used to sign the user in with their Google account.',
  },
  'identity.email': {
    categories: [PII],
    confidence: 'high',
    explanation: 'Reads the email address of the signed-in Google account.',
    justification: 'Used to read the user’s email address to [describe the feature].',
  },
  geolocation: {
    categories: ['Location'],
    confidence: 'high',
    explanation: 'Reads the device’s GPS or network location.',
    justification: 'Used to read the user’s location to [describe the feature].',
  },
  clipboardRead: {
    categories: [WC],
    confidence: 'medium',
    explanation: 'Reads whatever the user copied, which is usually website content and can be anything.',
    justification: 'Used to read the clipboard when the user [describe the action].',
  },
  webRequest: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Observes network requests, including the URLs of pages and resources.',
    justification: 'Used to observe network requests in order to [describe the feature].',
  },
  declarativeNetRequest: {
    categories: [WH],
    confidence: 'low',
    explanation:
      'Blocks or modifies requests by rules; the extension does not see URLs unless feedback is used.',
    justification: 'Used to block or modify network requests by rule to [describe the feature].',
  },
  declarativeNetRequestFeedback: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Reports which requests matched a rule, including their URLs.',
    justification: 'Used to debug or report which requests the extension’s rules matched.',
  },
  declarativeNetRequestWithHostAccess: {
    categories: [WH],
    confidence: 'low',
    explanation: 'Like declarativeNetRequest, limited to sites the extension has host access to.',
    justification: 'Used to redirect or modify requests on [which sites] to [describe the feature].',
  },
  scripting: {
    categories: [WC],
    confidence: 'medium',
    explanation: 'Injects scripts into pages, which can read page content.',
    justification: 'Used to inject a script into the current page when the user [describe the action].',
  },
  storage: {
    categories: [],
    confidence: 'low',
    explanation: 'Local storage on its own is not collection. chrome.storage.sync is reported separately.',
    justification: 'Used to save the user’s settings.',
  },
  unlimitedStorage: {
    categories: [],
    confidence: 'low',
    explanation: 'Raises the local storage quota; no data category on its own.',
    justification: 'Used to store [describe what] locally without hitting the storage quota.',
  },
  management: {
    categories: [UA],
    confidence: 'medium',
    explanation:
      'Lists the other installed extensions and apps, which describes how the user uses the browser.',
    justification: 'Used to list or manage installed extensions to [describe the feature].',
  },
  downloads: {
    categories: [WH, UA],
    confidence: 'medium',
    explanation: 'Reads the download history, including file names and source URLs.',
    justification: 'Used to start or manage downloads when the user [describe the action].',
  },
  bookmarks: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Reads bookmarked URLs and titles, which reveal sites the user visits.',
    justification: 'Used to read and organise the user’s bookmarks.',
  },
  debugger: {
    categories: [WC, WH, UA],
    confidence: 'high',
    explanation:
      'Full DevTools access to pages: content, network traffic and input. Reviewers look at this closely.',
    justification: 'Used to attach to a tab via the DevTools protocol to [describe the feature].',
  },
  desktopCapture: {
    categories: [WC, 'Personal communications'],
    confidence: 'high',
    explanation: 'Captures the screen or windows, which can show any content, including messages.',
    justification: 'Used to record or capture the screen when the user starts a capture.',
  },
  tabCapture: {
    categories: [WC],
    confidence: 'high',
    explanation: 'Captures the audio and video of a tab.',
    justification: 'Used to capture the current tab’s audio or video when the user starts a capture.',
  },
  pageCapture: {
    categories: [WC],
    confidence: 'high',
    explanation: 'Saves a full page as MHTML, including all of its content.',
    justification: 'Used to save the current page as MHTML when the user asks.',
  },
  proxy: {
    categories: [WH],
    confidence: 'medium',
    explanation: 'Routes traffic through a proxy, which can see every site the user visits.',
    justification: 'Used to route browser traffic through [which proxy] to [describe the feature].',
  },
  nativeMessaging: {
    categories: ['Other user data'],
    confidence: 'low',
    explanation: 'Sends messages to a native app on the computer; what is sent depends on your code.',
    justification: 'Used to talk to the companion desktop app [name] to [describe the feature].',
  },
  oauth2: {
    categories: [AUTH, PII],
    confidence: 'high',
    explanation:
      'The manifest declares an OAuth client, so the extension obtains access tokens for the user.',
    justification: 'Used to sign the user in with their Google account.',
  },
};

/** Host patterns that cover every site. */
export const BROAD_HOSTS = new Set([
  '<all_urls>',
  '*://*/*',
  'http://*/*',
  'https://*/*',
  '*://*/',
  'file:///*',
]);
