// Third parties that commonly receive personal data from Indian startups.
// `packages` are matched against dependency names, `hosts` against URLs in code.
// `home` is where the company is based. That is not the same as where it stores your
// data, so the dashboard asks you to confirm the storage country yourself.

const v = (id, name, purpose, home, packages, hosts = []) => ({ id, name, purpose, home, packages, hosts });

export const VENDORS = [
  // Payments
  v('razorpay', 'Razorpay', 'Payments', 'India', ['razorpay', 'razorpay-flutter', 'react-native-razorpay'], ['api.razorpay.com', 'checkout.razorpay.com']),
  v('cashfree', 'Cashfree', 'Payments', 'India', ['cashfree', 'cashfree-pg', '@cashfreepayments'], ['api.cashfree.com', 'sdk.cashfree.com']),
  v('payu', 'PayU', 'Payments', 'India', ['payu', 'payu-websdk'], ['secure.payu.in', 'info.payu.in']),
  v('phonepe', 'PhonePe', 'Payments', 'India', ['phonepe', 'phonepe-pg', 'pg-sdk-node'], ['api.phonepe.com']),
  v('stripe', 'Stripe', 'Payments', 'United States', ['stripe', '@stripe', 'flutter-stripe'], ['api.stripe.com', 'js.stripe.com']),
  v('dodo-payments', 'Dodo Payments', 'Payments', 'United States', ['dodopayments', 'dodopayments-checkout', '@dodopayments'], ['dodopayments.com']),
  v('setu', 'Setu', 'Payments and KYC', 'India', ['@setu'], ['setu.co']),
  // Analytics
  v('google-analytics', 'Google Analytics', 'Website analytics', 'United States', ['react-ga', 'react-ga4', 'vue-gtag', '@next/third-parties'], ['googletagmanager.com', 'google-analytics.com']),
  v('mixpanel', 'Mixpanel', 'Product analytics', 'United States', ['mixpanel', 'mixpanel-browser', 'mixpanel-react-native', 'mixpanel-flutter'], ['cdn.mxpnl.com', 'api.mixpanel.com']),
  v('amplitude', 'Amplitude', 'Product analytics', 'United States', ['@amplitude', 'amplitude', 'amplitude-js', 'amplitude-flutter'], ['cdn.amplitude.com', 'api2.amplitude.com']),
  v('segment', 'Segment', 'Event routing', 'United States', ['@segment', 'analytics-node', 'analytics-python'], ['cdn.segment.com', 'api.segment.io']),
  v('posthog', 'PostHog', 'Product analytics', 'United States', ['posthog', 'posthog-js', 'posthog-node', 'posthog-react-native'], ['posthog.com']),
  v('hotjar', 'Hotjar', 'Session recording', 'Malta', ['@hotjar', 'react-hotjar'], ['static.hotjar.com']),
  v('clarity', 'Microsoft Clarity', 'Session recording', 'United States', ['@microsoft/clarity', 'react-microsoft-clarity'], ['clarity.ms']),
  v('fullstory', 'FullStory', 'Session recording', 'United States', ['@fullstory'], ['edge.fullstory.com', 'fullstory.com']),
  v('vercel', 'Vercel', 'Hosting, file storage and analytics', 'United States', ['@vercel/analytics', '@vercel/speed-insights', '@vercel/blob', '@vercel/kv', '@vercel/postgres'], ['vercel-storage.com', 'vercel-scripts.com', 'vercel-insights.com']),
  v('calendly', 'Calendly', 'Booking meetings', 'United States', ['react-calendly'], ['calendly.com']),
  // Advertising
  v('meta-pixel', 'Meta Pixel', 'Advertising', 'United States', ['react-facebook-pixel', 'facebook-nodejs-business-sdk', 'facebook-business', 'react-native-fbsdk-next'], ['connect.facebook.net', 'graph.facebook.com']),
  v('google-ads', 'Google Ads', 'Advertising', 'United States', ['google-ads-api'], ['googleadservices.com', 'doubleclick.net']),
  v('appsflyer', 'AppsFlyer', 'Ad attribution', 'Israel', ['appsflyer', 'react-native-appsflyer', 'appsflyer-sdk'], ['appsflyer.com']),
  v('branch', 'Branch', 'Ad attribution', 'United States', ['branch-sdk', 'react-native-branch', 'flutter-branch-sdk'], ['api2.branch.io']),
  v('linkedin-insight', 'LinkedIn Insight Tag', 'Advertising', 'United States', [], ['snap.licdn.com']),
  // Messaging and engagement
  v('moengage', 'MoEngage', 'Customer messaging', 'India', ['moengage', 'react-native-moengage', '@moengage', 'moengage-flutter'], ['moengage.com']),
  v('clevertap', 'CleverTap', 'Customer messaging', 'United States', ['clevertap', 'clevertap-react-native', 'clevertap-web-sdk', 'clevertap-plugin'], ['clevertap.com', 'wzrkt.com']),
  v('webengage', 'WebEngage', 'Customer messaging', 'India', ['webengage', 'react-native-webengage', 'webengage-flutter'], ['webengage.com']),
  v('onesignal', 'OneSignal', 'Push notifications', 'United States', ['onesignal', 'react-onesignal', 'react-native-onesignal', 'onesignal-flutter'], ['cdn.onesignal.com', 'onesignal.com']),
  v('twilio', 'Twilio', 'SMS and calls', 'United States', ['twilio'], ['api.twilio.com']),
  v('msg91', 'MSG91', 'SMS and OTP', 'India', ['msg91', 'msg91-api'], ['api.msg91.com', 'control.msg91.com']),
  v('gupshup', 'Gupshup', 'WhatsApp and SMS', 'United States', ['gupshup'], ['api.gupshup.io', 'gupshup.io']),
  v('exotel', 'Exotel', 'Calls and SMS', 'India', ['exotel'], ['api.exotel.com']),
  v('interakt', 'Interakt', 'WhatsApp messaging', 'India', [], ['api.interakt.ai']),
  v('sendgrid', 'SendGrid', 'Email', 'United States', ['@sendgrid', 'sendgrid', 'sendgrid-ruby'], ['api.sendgrid.com']),
  v('mailchimp', 'Mailchimp', 'Email marketing', 'United States', ['@mailchimp', 'mailchimp-marketing', 'mailchimp3'], ['api.mailchimp.com', 'list-manage.com']),
  v('postmark', 'Postmark', 'Email', 'United States', ['postmark'], ['api.postmarkapp.com']),
  v('resend', 'Resend', 'Email', 'United States', ['resend'], ['api.resend.com']),
  v('brevo', 'Brevo', 'Email marketing', 'France', ['@getbrevo', 'sib-api-v3-sdk'], ['api.brevo.com', 'api.sendinblue.com']),
  // Support and CRM
  v('freshworks', 'Freshworks', 'Customer support', 'United States', ['freshdesk', 'react-native-freshchat-sdk'], ['freshdesk.com', 'wchat.freshchat.com', 'freshworks.com']),
  v('zoho', 'Zoho', 'CRM and support', 'India', ['zoho', '@zohocrm'], ['zohoapis.in', 'zohoapis.com', 'salesiq.zoho.in', 'salesiq.zoho.com', 'salesiq.zohopublic.in']),
  v('intercom', 'Intercom', 'Customer support', 'United States', ['intercom-client', 'react-use-intercom', '@intercom'], ['widget.intercom.io', 'api.intercom.io']),
  v('zendesk', 'Zendesk', 'Customer support', 'United States', ['zendesk', 'node-zendesk'], ['static.zdassets.com', 'zendesk.com']),
  v('hubspot', 'HubSpot', 'CRM', 'United States', ['@hubspot', 'hubspot-api-client'], ['api.hubapi.com', 'js.hs-scripts.com']),
  v('salesforce', 'Salesforce', 'CRM', 'United States', ['jsforce', 'simple-salesforce', 'restforce'], ['salesforce.com']),
  v('leadsquared', 'LeadSquared', 'CRM', 'India', [], ['leadsquared.com']),
  v('tawk', 'tawk.to', 'Website chat', 'United States', [], ['embed.tawk.to']),
  // Hosting, storage, databases
  v('aws', 'Amazon Web Services', 'Hosting and storage', 'United States', ['aws-sdk', '@aws-sdk', 'boto3', 'aws-sdk-s3'], ['amazonaws.com']),
  v('gcp', 'Google Cloud', 'Hosting and storage', 'United States', ['@google-cloud', 'google-cloud-storage'], ['storage.googleapis.com']),
  v('azure', 'Microsoft Azure', 'Hosting and storage', 'United States', ['@azure', 'azure-storage-blob'], ['blob.core.windows.net']),
  v('firebase', 'Firebase', 'App backend', 'United States', ['firebase', 'firebase-admin', '@react-native-firebase', 'firebase-core', 'firebase-auth', 'firebase-messaging', 'cloud-firestore'], ['firebaseio.com', 'firebaseapp.com']),
  v('supabase', 'Supabase', 'App backend', 'United States', ['@supabase', 'supabase', 'supabase-flutter'], ['supabase.co']),
  v('mongodb-atlas', 'MongoDB Atlas', 'Database hosting', 'United States', [], ['mongodb.net']),
  v('cloudinary', 'Cloudinary', 'Image storage', 'United States', ['cloudinary', 'next-cloudinary'], ['res.cloudinary.com', 'api.cloudinary.com']),
  v('algolia', 'Algolia', 'Search', 'France', ['algoliasearch', '@algolia'], ['algolia.net']),
  // Sign-in and KYC
  v('auth0', 'Auth0', 'Sign-in', 'United States', ['auth0', '@auth0', 'auth0-js'], ['auth0.com']),
  v('clerk', 'Clerk', 'Sign-in', 'United States', ['@clerk'], ['clerk.accounts.dev']),
  v('truecaller', 'Truecaller', 'Sign-in', 'Sweden', ['truecaller', 'truecaller-sdk'], ['truecaller.com']),
  v('digio', 'Digio', 'KYC and e-sign', 'India', ['digio'], ['api.digio.in', 'digio.in']),
  v('hyperverge', 'HyperVerge', 'KYC', 'India', ['hyperverge', 'hypersnapsdk'], ['hyperverge.co']),
  v('signzy', 'Signzy', 'KYC', 'India', ['signzy'], ['signzy.app', 'signzy.tech']),
  // Delivery
  v('shiprocket', 'Shiprocket', 'Delivery', 'India', ['shiprocket'], ['apiv2.shiprocket.in']),
  v('delhivery', 'Delhivery', 'Delivery', 'India', ['delhivery'], ['track.delhivery.com']),
  // Monitoring
  v('sentry', 'Sentry', 'Error tracking', 'United States', ['@sentry', 'sentry-sdk', 'sentry-ruby', 'sentry-rails', 'sentry-flutter'], ['ingest.sentry.io', 'browser.sentry-cdn.com']),
  v('datadog', 'Datadog', 'Monitoring', 'United States', ['dd-trace', '@datadog', 'ddtrace', 'datadog'], ['datadoghq.com']),
  v('newrelic', 'New Relic', 'Monitoring', 'United States', ['newrelic'], ['newrelic.com', 'js-agent.newrelic.com']),
  v('logrocket', 'LogRocket', 'Session recording', 'United States', ['logrocket'], ['cdn.logrocket.io']),
  // AI
  v('openai', 'OpenAI', 'AI processing', 'United States', ['openai', '@ai-sdk/openai'], ['api.openai.com']),
  v('anthropic', 'Anthropic', 'AI processing', 'United States', ['anthropic', '@anthropic-ai', '@ai-sdk/anthropic'], ['api.anthropic.com']),
  v('google-ai', 'Google Gemini', 'AI processing', 'United States', ['@google/generative-ai', '@google/genai', 'google-generativeai', 'google-genai'], ['generativelanguage.googleapis.com']),
  v('sarvam', 'Sarvam AI', 'AI processing', 'India', ['sarvamai'], ['api.sarvam.ai']),
];

// Trackers that should wait for consent before they load on a page.
export const TRACKERS = new Set(['google-analytics', 'mixpanel', 'amplitude', 'segment', 'posthog', 'hotjar', 'clarity',
  'fullstory', 'meta-pixel', 'google-ads', 'linkedin-insight', 'moengage', 'clevertap', 'webengage', 'onesignal', 'logrocket', 'hubspot']);

const canonical = (dep) => dep.toLowerCase().replace(/_/g, '-');

const byPackage = new Map();
const byScope = new Map();
for (const vendor of VENDORS) {
  for (const p of vendor.packages) {
    byPackage.set(p, vendor);
    if (/^@[^/]+$/.test(p)) byScope.set(p, vendor);
  }
}

export function vendorForPackage(dep) {
  const name = canonical(dep);
  return byPackage.get(name) || byScope.get(name.split('/')[0]) || null;
}

const hostIndex = VENDORS.flatMap((vendor) => vendor.hosts.map((host) => [host, vendor]));

/** Vendors whose host appears in a URL on this line. */
export function vendorsInLine(line) {
  const found = new Set();
  for (const m of line.matchAll(/(?:https?:|wss?:|mongodb\+srv:)?\/\/([^\s/"'`<>)\\]+)/g)) {
    const host = m[1].toLowerCase().replace(/^[^@]*@/, '').replace(/:\d+$/, '');
    for (const [known, vendor] of hostIndex) {
      if (host === known || host.endsWith(`.${known}`)) found.add(vendor);
    }
  }
  return [...found];
}
