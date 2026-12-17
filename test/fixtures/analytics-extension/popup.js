import posthog from 'posthog-js';
posthog.init('phc_test', { api_host: 'https://eu.i.posthog.com' });
posthog.capture('popup_opened');
