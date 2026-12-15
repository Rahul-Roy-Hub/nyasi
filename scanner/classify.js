// Decides whether a column name looks like personal data. Names only: the scanner
// never reads the values stored in a database.

// `high` marks data that causes the most harm if leaked. The DPDP Act itself has no
// separate "sensitive" class; this is the kit's own flag for prioritising work.
export const CATEGORIES = {
  contact: { label: 'Contact details' },
  identity: { label: 'Identity' },
  government_id: { label: 'Government ID', high: true },
  financial: { label: 'Financial', high: true },
  health: { label: 'Health', high: true },
  biometric: { label: 'Biometric', high: true },
  credentials: { label: 'Login secrets', high: true },
  location: { label: 'Location' },
  device: { label: 'Device and online' },
  behaviour: { label: 'Activity' },
  family: { label: 'Family and children', high: true },
  beliefs: { label: 'Caste, religion and orientation', high: true },
  work: { label: 'Work and education' },
  free_text: { label: 'Free text that may contain personal data' },
  link: { label: 'Link to a person' },
};

// `aadhaarNumber`, `AadhaarNumber` and `aadhaar-number` all become `aadhaar_number`.
export function normalise(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

const w = (body) => new RegExp(`(?:^|_)(?:${body})(?:_|$)`);

// Tables that describe people, as opposed to products, jobs or settings.
const PERSON_TABLE = w(
  'users?|customers?|clients?|buyers?|sellers?|members?|people|persons?|contacts?|leads?|employees?|staff|' +
  'patients?|doctors?|students?|teachers?|parents?|guardians?|children|child|kids?|profiles?|accounts?|' +
  'subscribers?|drivers?|riders?|agents?|candidates?|applicants?|borrowers?|beneficiar(?:y|ies)|nominees?|' +
  'kyc|address(?:es)?|recipients?|visitors?|guests?|passengers?|tenants?|admins?|addressbook|authors?',
);
// "user_settings.name" or "account_types.name" describe a thing, not a person.
const THING_TABLE = w('types?|categor(?:y|ies)|roles?|permissions?|settings?|plans?|templates?|tags?|groups?|status(?:es)?|configs?|migrations?');

// Columns about a field rather than holding it: email_verified, phone_count.
const ABOUT = /_(?:count|enabled|verified|verification_sent|template|template_id|status|type|format|length|required|subject|provider|config|settings?|limit|quota|sent|opt_in|opted_in|priority|order|visible|hash_algo|algo|label|placeholder)$/;
const ABOUT_PREFIX = /^(?:is|has|can|should|show|enable|allow|num|count|max|min|total)_/;

const person = (table) => PERSON_TABLE.test(table) && !THING_TABLE.test(table);

// Order matters: first match wins. `conf` may depend on the table.
const RULES = [
  // Government IDs
  ['Aadhaar number', 'government_id', w('aadh?aar|aadhar|adhaar|adhar|uidai|aadh?aar_?(?:no|num|number)|vid_number')],
  ['PAN', 'government_id', w('pan|pan_?(?:no|num|number|card)|pancard')],
  ['Passport number', 'government_id', w('passport|passport_?(?:no|num|number)')],
  ['Voter ID', 'government_id', w('voter_?(?:id|card)|epic_?(?:no|number)')],
  ['Driving licence', 'government_id', w('driving_?licen[cs]e|driver_?licen[cs]e|dl_?(?:no|number)|licen[cs]e_?(?:no|number)')],
  ['Other ID number', 'government_id', w('uan|esic_?(?:no|number)|ration_?card|abha|abha_?(?:id|number)|ssn|national_?id|id_?proof(?:_?(?:no|number|url))?|kyc_?(?:doc|document|id|number|url)s?')],
  ['GSTIN', 'government_id', w('gstin|gst_?(?:no|num|number)'), 'low'],
  // Login secrets
  ['Password', 'credentials', w('password|passwd|pwd|password_?(?:hash|digest)|encrypted_password|passcode|mpin|login_?pin')],
  ['One-time code', 'credentials', w('otp|otp_?(?:code|secret)|totp_?secret|two_?factor_?secret|mfa_?secret')],
  ['Login token', 'credentials', w('(?:access|refresh|session|auth|reset|remember|reset_password|remember_me|api)_?token|session_?key'), 'medium'],
  // Financial
  ['Card details', 'financial', w('card_?(?:no|num|number|last_?4|last_?four|holder|holder_name)|cvv|cvc|cc_?(?:no|num|number)')],
  ['Bank account', 'financial', w('account_?(?:no|num|number)|bank_?(?:account|acct|ac)(?:_?(?:no|num|number|name))?|acc_?(?:no|number)|iban|beneficiary_?account')],
  ['IFSC', 'financial', w('ifsc|ifsc_?code'), 'medium'],
  ['UPI ID', 'financial', w('upi|upi_?(?:id|vpa|address|handle)|vpa')],
  ['Income or salary', 'financial', w('salary|ctc|income|monthly_?income|annual_?income|net_?worth')],
  ['Credit score', 'financial', w('credit_?(?:score|limit)|cibil|cibil_?score')],
  // Biometric and health
  ['Biometric data', 'biometric', w('fingerprint|face_?(?:id|print|embedding|encoding|template)|iris|retina|voice_?print|biometric|biometrics|selfie|selfie_?url|liveness')],
  ['Health information', 'health', w('diagnosis|diagnoses|medical_?(?:history|record|condition|notes?)|prescriptions?|allerg(?:y|ies)|blood_?(?:group|type|pressure|sugar)|symptoms?|disease|illness|medications?|disability|pregnan(?:t|cy)|menstrual|bmi|mental_?health|lab_?(?:result|report)s?')],
  // Family and children
  ["Parent or guardian", 'family', w('(?:parent|guardian|father|mother|spouse|husband|wife|nominee|emergency_?contact)s?(?:_?(?:name|phone|mobile|email|number|relation))?')],
  ['Child flag or school', 'family', /^(?:is_minor|is_child|minor|child_name|child_dob|school|school_name|grade_level)$/, 'medium'],
  // Beliefs
  ['Caste or religion', 'beliefs', w('caste|caste_?category|religion|sub_?caste|community_?name')],
  ['Orientation or politics', 'beliefs', w('sexual_?orientation|orientation_?preference|political_?(?:view|party|affiliation)s?|trade_?union')],
  // Before contact, because ip_address and mac_address also contain "address"
  ['IP address', 'device', w('ip|ip_?(?:address|addr)|remote_?(?:ip|addr)|(?:last|current)_?(?:login|sign_?in)_?ip|client_?ip')],
  ['Device identifier', 'device', w('device_?(?:id|token|fingerprint|uuid)|imei|android_?id|idfa|gaid|adid|advertising_?id|fcm_?token|push_?token|apns_?token|mac_?address')],
  // Contact
  ['Email address', 'contact', w('e_?mail|email_?(?:id|address|addr)|user_?email|mail_?id')],
  ['Phone number', 'contact', w('phone|mobile|msisdn|whats_?app|telephone|tel|cell|contact_?(?:no|num|number)|(?:phone|mobile|whatsapp)_?(?:no|num|number)|alternate_?(?:no|number)')],
  ['Postal address', 'contact', w('address|address_?line_?\\d|address\\d|addr|addr_?\\d?|street|street_?address|landmark|flat_?no|house_?no|(?:shipping|billing|home|delivery|permanent|current|postal)_?address')],
  ['PIN code or city', 'contact', w('pin_?code|postal_?code|zip|zip_?code|city|district|locality'), (t) => (person(t) || w('orders?|shipments?|deliver(?:y|ies)').test(t) ? 'medium' : null)],
  // Identity
  ['Name', 'identity', w('(?:first|last|middle|full|display|nick|sur|maiden|customer|user|contact|employee|patient|student|recipient|receiver|sender|shipping|billing|applicant|candidate)_?name|surname|fname|lname|firstname|lastname|fullname')],
  ['Name', 'identity', /^name$/, (t) => (person(t) ? 'high' : null)],
  ['Username', 'identity', w('username|user_?handle|login_?id|screen_?name')],
  ['Date of birth or age', 'identity', w('dob|date_?of_?birth|birth_?(?:date|day)|birthday|year_?of_?birth|age|age_?group')],
  ['Gender', 'identity', w('gender|sex')],
  ['Photo', 'identity', w('avatar|avatar_?url|photo|photo_?url|profile_?(?:pic|picture|photo|image)(?:_?url)?|signature_?(?:image|url)'), (t) => (person(t) ? 'high' : 'medium')],
  ['Nationality', 'identity', w('nationality|citizenship|marital_?status|mother_?tongue')],
  // Location
  ['Precise location', 'location', w('lat|lng|lon|latitude|longitude|geo|geo_?(?:point|location|hash)|geolocation|coordinates?|gps|last_?location|current_?location')],
  // Device and online
  ['Browser details', 'device', w('user_?agent|browser_?fingerprint|cookie_?id|visitor_?id|anonymous_?id|ga_?client_?id|fbp|fbc|gclid'), 'medium'],
  ['Social account', 'device', w('(?:google|facebook|fb|linkedin|instagram|twitter|github|apple|truecaller)_?(?:id|uid|handle|url|profile|username)'), 'medium'],
  // Activity
  ['Search or browsing history', 'behaviour', w('search_?(?:query|term|history|keyword)s?|browsing_?history|page_?views?|viewed_?products?|watch_?history|click_?stream|utm_?(?:source|campaign)')],
  ['Last activity', 'behaviour', /^(?:last_?(?:login|seen|active|activity|sign_in|visited)(?:_at|_on|_time)?|current_sign_in_at)$/, 'medium'],
  // Work and education
  ['CV', 'work', w('resume|resume_?url|cv|cv_?url|cover_?letter')],
  ['Employment details', 'work', w('employee_?(?:id|code|no|number)|designation|job_?title|employer|company_?name|occupation'), (t) => (person(t) ? 'medium' : 'low')],
  ['Education details', 'work', w('qualification|qualifications|degree|college|university|roll_?(?:no|number)|marks|cgpa'), 'medium'],
  // Free text
  ['Free text', 'free_text', w('notes?|comments?|messages?|feedback|remarks|bio|about_?me|transcript|chat_?(?:log|history)|complaint|query_?text|delivery_?instructions?|gift_?message'), 'low'],
  // Links
  ['Person reference', 'link', /^(?:user|customer|client|member|employee|patient|student|buyer|seller|driver|rider|contact|lead|subscriber|account|profile|owner|author|created_by|updated_by|assigned_to)_?(?:id|uuid|ref)$/, 'high'],
];

const ENCRYPTED = /(?:^|_)(?:enc|encrypted|cipher|ciphertext|hash|hashed|digest|sha256|bcrypt|masked|token|tokenized|tokenised|vault|last_?4|last_?four)(?:_|$)/;
// Names that end like an "about" column but do hold the data itself.
const HOLDS_DATA = /^(?:is_minor|is_child|minor|marital_status|blood_type|credit_limit)$/;
const BOOLEAN = /^(?:bool|boolean|tinyint\(1\)|booleanfield)/i;

/** Returns null, or { label, category, confidence, high, protectedName }. */
export function classify(column, table = '', type = '') {
  const name = normalise(column);
  const owner = normalise(table);
  if (!name) return null;
  if (BOOLEAN.test(type) && !/^(?:is_)?(?:minor|child)$/.test(name)) return null;
  const aboutField = ABOUT.test(name) || ABOUT_PREFIX.test(name);

  for (const [label, category, pattern, conf = 'high'] of RULES) {
    if (!pattern.test(name)) continue;
    const confidence = typeof conf === 'function' ? conf(owner) : conf;
    if (!confidence) continue;
    if (aboutField && !HOLDS_DATA.test(name)) return null;
    return {
      label,
      category,
      confidence,
      high: Boolean(CATEGORIES[category].high),
      protectedName: ENCRYPTED.test(name),
    };
  }
  return null;
}

/** The column that identifies a person in this table, used to write lookup queries. */
export function personKey(table, columns) {
  const names = columns.map((c) => c.name);
  const direct = names.find((n) => /^(?:user|customer|client|member|employee|patient|student|buyer|account|profile|subscriber|lead)_?(?:id|uuid)$/.test(normalise(n)));
  const owner = normalise(table);
  if (/^(?:app_|auth_|tbl_)?(?:users?|customers?|clients?|members?|employees?|patients?|students?|subscribers?|leads?|contacts?|people)$/.test(owner)) {
    return names.find((n) => /^_?id$|^uuid$/i.test(n)) || direct || null;
  }
  return direct || names.find((n) => /^(?:email|phone|mobile)$/.test(normalise(n))) || null;
}

/** Is this table about people at all? Used to keep link-only tables in the map. */
export const isPersonTable = (table) => person(normalise(table));
