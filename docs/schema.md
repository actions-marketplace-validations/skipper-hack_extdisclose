# `report.json` schema (version 1)

`schemaVersion` changes only when a field is removed or changes meaning. New fields can appear in any release.

```ts
interface Report {
  schemaVersion: 1;
  tool: { name: 'extdisclose'; version: string };
  generatedAt: string; // ISO 8601
  input: string; // path given on the command line
  manifest: {
    path: string;
    name: string; // __MSG_…__ names are resolved from _locales/<default_locale>
    description: string;
    version: string;
    manifestVersion: number;
    permissions: string[]; // API permissions only
    optionalPermissions: string[];
    hostPermissions: string[]; // MV3 host_permissions + MV2 host patterns in permissions
    contentScripts: { matches: string[]; js: string[] }[];
    background: unknown;
    externallyConnectable: unknown;
    webAccessibleResources: unknown;
    oauth2: unknown;
    hasKey: boolean;
  };
  summary: {
    filesTotal: number;
    filesScanned: number;
    findings: number;
    tick: Category[]; // suggested: off-device evidence with high or medium confidence
    review: Category[]; // off-device evidence with low confidence only
    uncategorizedOffDevice: number; // data leaves the device but no category is known
    noDataSuggested: boolean; // suggests "I do not collect any user data"
  };
  categories: {
    category: Category;
    status: 'tick' | 'review' | 'none';
    confidence: 'high' | 'medium' | 'low' | null;
    findings: string[]; // finding ids
  }[]; // always all 10 categories, in dashboard order
  findings: Finding[];
  domains: { domain: string; vendor: string | null; findings: string[] }[];
  remoteCode: { file: string; line: number; detail: string }[];
  certifications: string[]; // the three dashboard certifications, as reminders
  skipped: { file: string; reason: string }[];
  drift: { declared: Category[]; undeclared: Category[]; unused: Category[] } | null; // null without `declared` in config
}

interface Finding {
  id: string; // "<kind>:<detail>@<file>:<line>", or "permission:<name>" for manifest findings
  kind: 'permission' | 'api' | 'network' | 'sdk' | 'storage' | 'dom';
  detail: string;
  file: string;
  line: number;
  categories: Category[];
  confidence: 'high' | 'medium' | 'low';
  offDevice: boolean; // true when the data can leave the device
  explanation: string; // plain English
  domain?: string; // network and SDK findings; "(dynamic)" when the URL is built at runtime
}

type Category =
  | 'Personally identifiable information'
  | 'Health information'
  | 'Financial and payment information'
  | 'Authentication information'
  | 'Personal communications'
  | 'Location'
  | 'Web history'
  | 'User activity'
  | 'Website content'
  | 'Other user data';
```

## How `offDevice` and `confidence` are decided

Data that never leaves the device is not "collection" by the Chrome Web Store's definition.

- Network sinks, third-party SDKs and `chrome.storage.sync` are off-device.
- A file that both reads sensitive data and contains a network or SDK sink links the two: both become off-device with high confidence.
- A read in a file with no sink, in an extension that sends data elsewhere, may still be forwarded (for example through `chrome.runtime.sendMessage`). It becomes off-device one confidence step lower.
- In an extension with no sinks at all, reads are on-device only, low confidence: "probably not collection".
