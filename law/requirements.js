// What the DPDP Act, 2023 and DPDP Rules, 2025 ask of an ordinary Data Fiduciary,
// expressed as requirements the kit can track. Wording is a plain-language
// paraphrase; `cite` points to the provision. Source: G.S.R. 846(E), 13 Nov 2025,
// and Act 22 of 2023. See docs/LAW.md for what each reading is based on.

// Rules are dated 13 Nov 2025; most obligations start "eighteen months after the
// date of publication". Some firms count from 14 Nov 2025, so this is the earlier
// and safer of the two dates in circulation.
export const DEADLINE = '2027-05-13';

// Rule 14(3): grievance response period may not exceed this.
export const MAX_GRIEVANCE_DAYS = 90;
// Rule 7(2)(b).
export const BOARD_REPORT_HOURS = 72;
// Separate law: CERT-In Directions of 28 April 2022.
export const CERTIN_HOURS = 6;
// Rules 6(1)(e) and 8(3): personal data, traffic data and logs kept at least this long.
export const MIN_RETENTION_MONTHS = 12;
// First Schedule, Part B, item 4(c). Binds registered Consent Managers only; used
// here as a sensible default because s.6(10) puts the burden of proof on you.
export const DEFAULT_CONSENT_YEARS = 7;

export const GROUPS = [
  { id: 'map', title: 'Know your data' },
  { id: 'consent', title: 'Notice and consent' },
  { id: 'security', title: 'Security safeguards' },
  { id: 'rights', title: "People's rights" },
  { id: 'breach', title: 'Breach readiness' },
  { id: 'vendors', title: 'Vendors and transfers' },
  { id: 'children', title: 'Children' },
  { id: 'sdf', title: 'Significant Data Fiduciaries' },
];

// how: 'auto'     -> worked out from what is in the kit
//      'declared' -> someone on the team states it, with a note on the evidence
export const REQUIREMENTS = [
  {
    id: 'map.inventory', group: 'map', how: 'auto', cite: 'Act s.8(4)',
    title: 'You know what personal data you hold and where',
    why: 'The Act does not ask for an inventory by name, but notices, erasure and breach reports all depend on one.',
  },
  {
    id: 'map.retention', group: 'map', how: 'auto', cite: 'Act s.8(7); Rule 8(3)',
    title: 'Every data store has a retention period of at least one year',
    why: 'Erase data once its purpose is over, but keep it and its logs for one year from processing first.',
  },
  {
    id: 'map.accuracy', group: 'map', how: 'declared', cite: 'Act s.8(3)',
    title: 'Data used for decisions or shared onward is kept accurate',
    why: 'Applies when data is used to decide something about a person, or passed to another company.',
    ask: 'How do people fix wrong details, and how do you check data before acting on it?',
  },
  {
    id: 'consent.notice', group: 'consent', how: 'auto', cite: 'Act s.5(1); Rule 3(a), (b)',
    title: 'A standalone notice lists each data item and why you need it',
    why: 'The notice must make sense on its own, separate from your terms or privacy policy.',
  },
  {
    id: 'consent.links', group: 'consent', how: 'auto', cite: 'Rule 3(c)',
    title: 'The notice says how to withdraw, use rights and complain to the Board',
    why: 'Each needs a specific link, not a general privacy page.',
  },
  {
    id: 'consent.languages', group: 'consent', how: 'auto', cite: 'Act s.5(3), s.6(3)',
    title: 'The notice is available in English and the 22 scheduled languages',
    why: 'People may choose English or any Eighth Schedule language.',
  },
  {
    id: 'consent.affirmative', group: 'consent', how: 'auto', cite: 'Act s.6(1)',
    title: 'Consent is a clear action, given purpose by purpose',
    why: 'No pre-ticked boxes, and no bundling of things the service does not need.',
  },
  {
    id: 'consent.withdraw', group: 'consent', how: 'auto', cite: 'Act s.6(4), s.6(6)',
    title: 'Withdrawing is as easy as agreeing, and your systems act on it',
    why: 'After withdrawal you and your vendors must stop within a reasonable time.',
  },
  {
    id: 'consent.proof', group: 'consent', how: 'auto', cite: 'Act s.6(10)',
    title: 'You can prove what each person was shown and agreed to',
    why: 'If it is questioned, the burden of proof is on you.',
  },
  {
    id: 'consent.existing', group: 'consent', how: 'declared', cite: 'Act s.5(2)',
    title: 'Existing users have been sent the new notice',
    why: 'People who agreed before the Act applies must get a notice as soon as reasonably practicable.',
    ask: 'When was it sent, to how many people, and by which channel?',
  },
  {
    id: 'security.protect', group: 'security', how: 'declared', cite: 'Rule 6(1)(a)',
    title: 'Personal data is encrypted, masked or tokenised',
    why: 'The scanner flags ID and account numbers that look like plain text.',
    ask: 'What is encrypted at rest and in transit, and how are the highest-risk fields protected?',
  },
  {
    id: 'security.access', group: 'security', how: 'declared', cite: 'Rule 6(1)(b)',
    title: 'Only the right people and systems can reach personal data',
    why: 'Covers your own team and any vendor that processes data for you.',
    ask: 'Who can reach production data, how is access granted and removed, and is MFA on?',
  },
  {
    id: 'security.monitor', group: 'security', how: 'declared', cite: 'Rule 6(1)(c)',
    title: 'Access to personal data is logged and reviewed',
    why: 'You need to be able to spot and investigate unauthorised access.',
    ask: 'Which logs record access, who reviews them, and how often?',
  },
  {
    id: 'security.backup', group: 'security', how: 'declared', cite: 'Rule 6(1)(d)',
    title: 'Backups let you keep running if data is lost',
    why: 'Loss of access to personal data also counts as a breach.',
    ask: 'How often do backups run, and when did you last test a restore?',
  },
  {
    id: 'security.logs', group: 'security', how: 'declared', cite: 'Rule 6(1)(e)',
    title: 'Security logs are kept for at least one year',
    why: 'Many hosting plans drop logs after 7 to 30 days, so check the setting.',
    ask: 'Where are logs kept, and what is the retention setting?',
  },
  {
    id: 'security.organisation', group: 'security', how: 'declared', cite: 'Rule 6(1)(g)',
    title: 'Someone owns security, and the team knows the basics',
    why: 'Safeguards have to be followed in practice as well as set up.',
    ask: 'Who owns it, and what training or written policy exists?',
  },
  {
    id: 'rights.published', group: 'rights', how: 'auto', cite: 'Rule 14(1)',
    title: 'Your site explains how to make a data request',
    why: 'Say how to ask, and which detail you need to find the person.',
  },
  {
    id: 'rights.contact', group: 'rights', how: 'auto', cite: 'Act s.8(9); Rule 9',
    title: 'A named contact for privacy questions is published',
    why: 'The same contact must appear in every reply to a request.',
  },
  {
    id: 'rights.period', group: 'rights', how: 'auto', cite: 'Rule 14(3)',
    title: 'You publish a response time of 90 days or less',
    why: 'The 90-day limit is written for grievances. The Rules set no day count for other requests.',
  },
  {
    id: 'rights.ontime', group: 'rights', how: 'auto', cite: 'Act s.11 to s.14',
    title: 'Requests are answered within your published time',
    why: 'Covers access, correction, erasure, grievances and nominations.',
  },
  {
    id: 'breach.plan', group: 'breach', how: 'auto', cite: 'Act s.8(6); Rule 7',
    title: 'The team has completed a practice breach',
    why: 'A full report is due to the Board within 72 hours, so rehearse it once.',
  },
  {
    id: 'breach.ontime', group: 'breach', how: 'auto', cite: 'Rule 7(1), (2)',
    title: 'Real breaches were reported to the Board and users in time',
    why: 'The Rules have no minimum size. Every personal data breach counts.',
  },
  {
    id: 'vendors.contract', group: 'vendors', how: 'auto', cite: 'Act s.8(2); Rule 6(1)(f)',
    title: 'Each vendor has a contract that includes security duties',
    why: 'You stay responsible for what vendors do with the data.',
  },
  {
    id: 'vendors.erasure', group: 'vendors', how: 'auto', cite: 'Act s.8(7)(b)',
    title: 'You know how to delete data from each vendor',
    why: 'Erasing your own copy is not enough.',
  },
  {
    id: 'vendors.transfer', group: 'vendors', how: 'auto', cite: 'Act s.16; Rule 15',
    title: 'You know which country each vendor keeps data in',
    why: 'Transfers abroad are allowed unless the Government restricts a country.',
  },
  {
    id: 'children.consent', group: 'children', how: 'declared', cite: 'Act s.9(1); Rule 10',
    title: "A parent's verified consent comes before using a child's data",
    why: 'A child is anyone under 18. You must check that the parent is an identifiable adult.',
    ask: 'How do you learn that a user is under 18, and how is the parent verified?',
  },
  {
    id: 'children.tracking', group: 'children', how: 'declared', cite: 'Act s.9(3)',
    title: 'No tracking, behavioural monitoring or targeted ads for children',
    why: 'Some schools, clinics and safety uses are exempt under the Fourth Schedule.',
    ask: 'How are analytics and ad tools switched off for under-18s?',
  },
  {
    id: 'sdf.duties', group: 'sdf', how: 'declared', cite: 'Act s.10; Rule 13',
    title: 'Data Protection Officer, yearly impact assessment and yearly audit',
    why: 'Only applies if the Government has notified you as a Significant Data Fiduciary.',
    ask: 'Who is the Officer, and when were the last assessment and audit done?',
  },
];

export const requirement = (id) => REQUIREMENTS.find((r) => r.id === id);

// Constitution of India, Eighth Schedule, plus English.
export const LANGUAGES = [
  ['en', 'English', 'English'], ['hi', 'Hindi', 'हिन्दी'], ['as', 'Assamese', 'অসমীয়া'],
  ['bn', 'Bengali', 'বাংলা'], ['brx', 'Bodo', 'बर’'], ['doi', 'Dogri', 'डोगरी'],
  ['gu', 'Gujarati', 'ગુજરાતી'], ['kn', 'Kannada', 'ಕನ್ನಡ'], ['ks', 'Kashmiri', 'کٲشُر'],
  ['kok', 'Konkani', 'कोंकणी'], ['mai', 'Maithili', 'मैथिली'], ['ml', 'Malayalam', 'മലയാളം'],
  ['mni', 'Manipuri', 'মৈতৈলোন্'], ['mr', 'Marathi', 'मराठी'], ['ne', 'Nepali', 'नेपाली'],
  ['or', 'Odia', 'ଓଡ଼ିଆ'], ['pa', 'Punjabi', 'ਪੰਜਾਬੀ'], ['sa', 'Sanskrit', 'संस्कृतम्'],
  ['sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ'], ['sd', 'Sindhi', 'سنڌي'], ['ta', 'Tamil', 'தமிழ்'],
  ['te', 'Telugu', 'తెలుగు'], ['ur', 'Urdu', 'اردو'],
].map(([code, name, native]) => ({ code, name, native, rtl: ['ks', 'sd', 'ur'].includes(code) }));

export const language = (code) => LANGUAGES.find((l) => l.code === code);

// The grounds on which a startup can process data. State-only uses in s.7 are left out.
export const BASES = [
  { id: 'consent', label: 'Consent', cite: 'Act s.6' },
  { id: 'volunteered', label: 'They gave it for this purpose and did not object', cite: 'Act s.7(a)' },
  { id: 'legal', label: 'Required by law or a court order', cite: 'Act s.7(d), (e)' },
  { id: 'employment', label: 'Employment', cite: 'Act s.7(i)' },
  { id: 'emergency', label: 'Medical emergency, epidemic or disaster', cite: 'Act s.7(f) to (h)' },
];

export const REQUEST_TYPES = [
  { id: 'access', label: 'See my data', cite: 'Act s.11', staff: 'Access' },
  { id: 'correction', label: 'Correct or complete my data', cite: 'Act s.12(2)', staff: 'Correction' },
  { id: 'erasure', label: 'Delete my data', cite: 'Act s.12(3)', staff: 'Erasure' },
  { id: 'grievance', label: 'Make a complaint to us', cite: 'Act s.13', staff: 'Grievance' },
  { id: 'nomination', label: 'Nominate someone to act for me', cite: 'Act s.14', staff: 'Nomination' },
];

// Rule 7, field by field. `to`: who must receive it.
export const BREACH_FIELDS = [
  { id: 'nature', to: ['users', 'board', 'full'], cite: 'Rule 7(1)(a), 7(2)(a)', label: 'What happened', hint: 'The nature of the breach, in plain words' },
  { id: 'extent', to: ['users', 'board', 'full'], cite: 'Rule 7(1)(a), 7(2)(a)', label: 'How much data and how many people', hint: 'Best current estimate. You can update it.' },
  { id: 'timing', to: ['users', 'board', 'full'], cite: 'Rule 7(1)(a), 7(2)(a)', label: 'When it happened', hint: 'Start and end, if known' },
  { id: 'location', to: ['board', 'full'], cite: 'Rule 7(2)(a)', label: 'Where it happened', hint: 'System, server region or office' },
  { id: 'impact', to: ['board', 'full'], cite: 'Rule 7(2)(a)', label: 'Likely impact', hint: 'Overall impact, for the Board' },
  { id: 'consequences', to: ['users'], cite: 'Rule 7(1)(b)', label: 'What it could mean for the person', hint: 'For example scam calls or account takeover' },
  { id: 'mitigation', to: ['users', 'full'], cite: 'Rule 7(1)(c), 7(2)(b)(iii)', label: 'What you have done and are doing', hint: 'Steps to reduce the risk' },
  { id: 'safety', to: ['users'], cite: 'Rule 7(1)(d)', label: 'What the person can do to stay safe', hint: 'For example change password or ignore OTP calls' },
  { id: 'cause', to: ['full'], cite: 'Rule 7(2)(b)(ii)', label: 'Events and reasons behind it', hint: 'The broad facts that led to the breach' },
  { id: 'culprit', to: ['full'], cite: 'Rule 7(2)(b)(iv)', label: 'Findings about who caused it', hint: 'Write "Not yet known" if that is the case' },
  { id: 'remedy', to: ['full'], cite: 'Rule 7(2)(b)(v)', label: 'Steps to stop it happening again', hint: 'Remedial measures taken' },
];
