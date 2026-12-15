import { ChevronRightIcon, ClipboardCheckIcon, DatabaseIcon, GlobeIcon, InboxIcon, ShieldAlertIcon, ShieldCheckIcon, SquareCheckIcon } from 'lucide-react';
import { Code } from '@/components/client';
import { BreachExample, MapExample, NoticeExample, ReportExample, RequestExample, WebsiteExample } from '@/components/home';
import { GitHubMark, LinkButton, Logo, Mark, SHARE, SOURCE, SourceLink } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BOARD_REPORT_HOURS, CERTIN_HOURS, DEADLINE, GROUPS, REQUIREMENTS } from '@/law/requirements.js';
import { getApp } from '@/lib/app.js';
import { CONFIRM_DAYS } from '@/lib/requests.js';
import { publicSite } from '@/lib/site.js';
import { day, daysUntil } from '@/lib/util.js';
import { VENDORS } from '@/scanner/vendors.js';

const TITLE = 'Nyasi: get your startup ready for the DPDP Act';
export const metadata = { title: { absolute: TITLE }, openGraph: { title: TITLE, description: 'Check your website against India’s data protection law and see what to fix. Free and open source.', siteName: 'Nyasi', type: 'website', url: '/', images: [SHARE] }, twitter: { card: 'summary_large_image' }, description: 'Check your website and code against India’s data protection law. Nyasi gives small teams a consent notice, a data request page, breach reports and a readiness report.' };

const LAW = [['The DPDP Act, 2023', 'https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf'], ['The DPDP Rules, 2025', 'https://dpdpa.com/DPDP_Rules_2025_English_only.pdf']];
const NAV = [['Does it apply to you?', '#who'], ['What it does', '#parts'], ['The law', '#law'], ['Your data', '#data'], ['Questions', '#questions']];

const COVERED = [
  'Let people sign up, order or book online',
  'Keep names, phone numbers, emails or addresses, even in a spreadsheet',
  'Use analytics or ads that can single out a visitor',
  'Hold records about your own staff',
  'Work from another country, but sell to people in India',
];
const NOT_COVERED = ['Data a person keeps for their own private use', 'Details people have made public themselves', 'Paper records that never go into a computer'];

const PARTS = [
  ['Start here', GlobeIcon, 'Website check', 'Type in your website address. Nyasi reads your home page and a few linked pages, as a visitor would, and lists what to fix.', WebsiteExample,
    ['Trackers that start before anyone agrees', 'A missing notice, privacy contact or request page', 'Every form that asks for personal data']],
  ['Act s.8(4)', DatabaseIcon, 'Data map', 'Run one command on your code. It lists every table that looks like it holds personal data, and the outside services that may receive it. It never reads the data itself.', MapExample,
    ['Understands SQL, Prisma, Django, Rails, Laravel, Mongoose and more', `Knows ${VENDORS.length} outside services, such as Razorpay and Google Analytics`, 'Flags ID numbers stored as plain text, and personal data in logs']],
  ['Act s.6, Rule 3', SquareCheckIcon, 'Consent notice', 'One script tag on your website, or a web page inside your app. Trackers wait until someone agrees. Each choice goes into a signed log, where any later change shows.', NoticeExample,
    ['In English and any of the 22 languages the law lists', 'People can change their mind at any time, in the same place', 'Your own code can ask: may I use this person’s data for this?']],
  ['Act ss.11 to 14', InboxIcon, 'Data requests', 'A public page where people ask to see, correct or delete their data, or make a complaint. You get the steps to follow and a drafted reply.', RequestExample,
    ['Confirms each request by email before you act on it', 'Counts down to the reply date you promised', 'Writes the queries for your own tables, ready for you to run']],
  ['Rule 7', ShieldAlertIcon, 'Breach reports', `A ${BOARD_REPORT_HOURS}-hour clock, and drafts of both reports to the Board and the message to the people affected.`, BreachExample,
    [`Reminds you of CERT-In’s separate ${CERTIN_HOURS}-hour report`, 'Shows what is still missing before you can send', 'Has a practice mode, so the real one is not your first']],
  ['For buyers', ClipboardCheckIcon, 'Readiness report', 'A private link for investors and large customers who ask how you handle data. Save it as a PDF, or let the link expire.', ReportExample,
    ['Says what is in place and what is not', 'Says which points Nyasi checked and which you stated', 'You can switch a link off at any time']],
];

const DATES = [
  ['November 2025', 'The Rules are published', 'The government sets up the Data Protection Board.'],
  ['November 2026', 'Consent Managers can register', 'This is for companies that manage consent for other businesses. Most startups can skip it.'],
  [day(DEADLINE), 'Almost everything else applies', 'Notices, consent, data requests, security, breach reports and deletion.'],
];
const PENALTIES = [
  ['₹250 crore', 'Not taking reasonable steps to keep data safe'],
  ['₹200 crore', 'Not telling the Board or the people affected about a breach'],
  ['₹200 crore', 'Breaking the rules about children’s data'],
  ['₹50 crore', 'Most other duties in the Act and Rules'],
];

const STEPS = [
  ['Check your website', 'See what visitors can and cannot find. You need only the address.', 'https://yourcompany.in', true],
  ['Scan your code', 'See where personal data lives and what looks risky. It runs on your own computer.', 'npm run scan -- .\\your-project'],
  ['Add the consent notice', 'Describe each reason you use data in plain words, publish, and paste one tag.', '<script type="module" src="…/sdk/nyasi.js"\n  data-nyasi-key="pk_…"></script>'],
  ['Share your report', 'Answer the questions Nyasi cannot check, then send a link that expires.', 'https://privacy.yourcompany.in/report/…', true],
];

const CUSTODY = [
  ['Stays with you', ['Your code. The scan runs on your computer and saves one file, which you can read before you add it.', 'The rows in your database. Nyasi sees the names of tables and columns, not what is in them.', 'Control of deletion. Nyasi writes the query, and you run it.']],
  ['Kept in Nyasi', ['Each choice: an ID for the person, what they chose, the version of the notice, the language and the time.', `The requests people send you, and your replies. If nobody confirms a request in ${CONFIRM_DAYS} days, its details are cleared.`, 'Your data map, vendors and answers. All of it sits in Nyasi’s own database, or in a Supabase project you choose. Supabase has a region in Mumbai.']],
  ['Goes to someone else', ['Your own name and email go to Clerk, the service that runs the login.', 'Emails go through the mail account you connect. Until you connect one, they wait for you to send them.', 'Nothing goes to advertisers. Nyasi has no analytics or trackers of its own.']],
];
const YOURS = [
  ['Legal advice', 'Nyasi is software. Ask a lawyer about the parts that depend on your business.'],
  ['Parents’ consent', 'If people under 18 use your product, you need a parent’s verified consent first. Nyasi asks how you do it, but does not do it for you.'],
  ['Acting on a “no”', 'When someone takes back consent, your own systems have to stop using the data. They can ask Nyasi before each use, but a developer has to add that.'],
  ['Checking translations', 'You write the notice in each language you need. Button labels come ready in 12 Indian languages, as drafts for a fluent speaker to check.'],
];

const QUESTIONS = [
  ['Will Nyasi make us compliant?', 'No software can promise that. Nyasi shows what is missing, gives you the tools for the engineering work, and keeps the proof. Some points depend on how your team works, and some need a lawyer.'],
  ['Do we need a developer?', 'Someone has to install Nyasi and run the code scan, which takes a few commands. Someone who can edit your website adds the consent notice. The website check, data requests and breach reports need no code.'],
  ['We already have a cookie banner. Is that enough?', 'Often not. The law asks for a notice that lists each item of personal data and what you use it for, and a separate yes for each purpose. Many cookie banners only ask about cookies.'],
  ['Does the scan send our code anywhere?', 'No. It runs on your computer and saves a file with names, places and the problems it found. Nothing is sent until you add that file to Nyasi yourself.'],
  ['What about people who signed up before the law applies?', 'You have to send them the new notice as soon as you reasonably can. Nyasi keeps this on your list until you say when and how you did it.'],
  ['Does it work in a mobile app?', 'Yes. Open the notice as a web page inside your app, or draw your own screen and let Nyasi keep the choices. It works with React Native, Flutter, Android and iOS.'],
  ['Is Nyasi a Consent Manager?', 'No. In the law, that is a registered company that people use to manage their consent across many businesses. Nyasi is a tool for your own company, and you do not have to register to use it.'],
  ['Can we run it ourselves and take our data out?', 'Yes. It runs on any computer or server with Node.js. You can download the consent log and check it without Nyasi, and back up everything with one command.'],
];

const SAMPLE = [
  ['You can prove what each person agreed to', 'Act s.6(10)', 'met'],
  ['Requests are answered within your published time', 'Act s.11 to s.14', 'met'],
  ['Every data store has a retention period', 'Act s.8(7); Rule 8(3)', 'partial'],
  ['The team has completed a practice breach', 'Act s.8(6); Rule 7', 'gap'],
];

const Preview = () => (
  <figure className="relative grid gap-3">
    <Card className="gap-3 shadow-lg [--card-spacing:--spacing(5)]">
      <CardHeader><CardTitle className="flex items-baseline justify-between gap-3"><span className="text-3xl font-semibold tracking-tight">18 of 25</span><span className="font-sans text-xs font-normal text-muted-foreground">Example data</span></CardTitle></CardHeader>
      <CardContent>
        <div className="flex gap-0.5" aria-hidden="true">{Array.from({ length: 25 }, (_, i) => <span key={i} className={`h-3 flex-1 first:rounded-l-full last:rounded-r-full ${i < 18 ? 'bg-success' : i < 23 ? 'bg-warning' : 'bg-destructive/35'}`} />)}</div>
        <ul className="mt-4 divide-y border-t">
          {SAMPLE.map(([title, cite, status]) => <li key={title} className="flex items-center justify-between gap-4 py-2.5"><span className="grid"><span className="leading-5 font-medium">{title}</span><span className="text-xs text-muted-foreground">{cite}</span></span><Mark status={status} /></li>)}
        </ul>
      </CardContent>
    </Card>
    <div className="ml-auto flex w-fit items-center gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-success shadow-sm sm:-mt-7 sm:-mr-4"><ShieldCheckIcon className="size-4 shrink-0" aria-hidden="true" /><span className="text-foreground">Consent log checked. None changed or missing.</span></div>
    <figcaption className="sr-only">An example of the readiness report</figcaption>
  </figure>
);

const H2 = ({ children }) => <h2 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{children}</h2>;
const Lead = ({ children }) => <p className="max-w-2xl text-muted-foreground">{children}</p>;
/** A full-width stripe of the page. */
const Band = ({ id, tint, children }) => <section id={id} className={`scroll-mt-4 ${tint ? 'border-y bg-sidebar' : ''}`}><div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-8 sm:py-20">{children}</div></section>;
const Out = ({ href, children }) => <a className="link" href={href} target="_blank" rel="noreferrer">{children}</a>;
const Dots = ({ items, className = '' }) => <ul className={`grid list-disc gap-2 pl-5 marker:text-primary ${className}`}>{items.map((x) => <li key={x} className="pl-1">{x}</li>)}</ul>;
// Opens without any script, and the words inside can be found with the browser's search.
const Fold = ({ title, end, open, children }) => (
  <details open={open} className="group/fold border-b py-1 [&_summary::-webkit-details-marker]:hidden">
    <summary className="flex list-none items-start gap-2.5 rounded-md py-3 font-medium outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50">
      <ChevronRightIcon className="mt-1 size-4 shrink-0 text-primary transition-transform group-open/fold:rotate-90" aria-hidden="true" /><span className="min-w-0 flex-1">{title}</span>{end && <span className="text-sm font-normal text-muted-foreground">{end}</span>}
    </summary>
    <div className="pb-4 pl-6.5 text-muted-foreground">{children}</div>
  </details>
);

const Part = ({ cite, Icon, title, text, Shown, points }) => (
  <li className="grid gap-x-8 gap-y-3 px-4 py-7 @xl:grid-cols-[8.5rem_minmax(0,1fr)] @xl:pr-6 @4xl:grid-cols-[8.5rem_minmax(0,1fr)_22rem]">
    <span className="text-sm leading-7 text-muted-foreground">{cite}</span>
    <div className="grid min-w-0 content-start gap-3">
      <h3 className="flex items-center gap-2.5 text-xl leading-7 font-semibold"><Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />{title}</h3>
      <p>{text}</p>
      <Dots items={points} className="text-muted-foreground" />
    </div>
    <div className="mt-2 min-w-0 @xl:col-start-2 @4xl:col-start-3 @4xl:mt-0"><Shown /></div>
  </li>
);

// The login pages carry different security rules, so links to them load a whole new page.
export default function HomePage() {
  const days = daysUntil(DEADLINE);
  const allowSignup = !publicSite && getApp().allowSignup;
  const worked = REQUIREMENTS.filter((r) => r.how === 'auto').length;
  return (
    <div className="text-base">
      <div className="border-b bg-sidebar">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <span className="flex items-center gap-2.5 font-heading text-base font-semibold"><Logo />Nyasi</span>
          <nav className="flex gap-5 text-sm max-lg:hidden" aria-label="On this page">{NAV.map(([label, href]) => <a key={href} href={href} className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">{label}</a>)}</nav>
          <nav className="flex gap-1.5" aria-label={publicSite ? 'Try it' : 'Account'}>{publicSite ? <><LinkButton variant="ghost" className="hover:bg-sidebar-accent max-sm:hidden" external href={SOURCE} target="_blank" rel="noreferrer"><GitHubMark data-icon="inline-start" />Source code</LinkButton><LinkButton variant="default" href="/check">Check my website</LinkButton></> : <LinkButton variant="ghost" className="hover:bg-sidebar-accent" external href="/login">Log in</LinkButton>}{allowSignup && <LinkButton variant="default" className="max-sm:hidden" external href="/signup">Create an account</LinkButton>}</nav>
        </header>
        <div className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-12 px-5 pt-10 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:pt-16 lg:pb-24">
          <div className="grid gap-6">
            <Badge variant="outline" className="h-7 bg-card px-3">{days > 0 ? `${days} days until most of the Act applies` : 'Most of the Act now applies'}</Badge>
            <h1 className="max-w-xl text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">Get your startup ready for India’s data protection law</h1>
            <p className="max-w-lg text-muted-foreground">Nyasi checks your website and your code against the DPDP Act, shows what is missing, and gives you the tools to fix it: a consent notice, a data request page and breach reports. It is made for small teams without a lawyer on staff.</p>
            <div className="flex flex-wrap gap-2.5">
              {publicSite && <LinkButton variant="default" className="h-11 px-5 text-base" href="/check">Check my website</LinkButton>}
              {allowSignup && <LinkButton variant="default" className="h-11 px-5 text-base" external href="/signup">Create an account</LinkButton>}
              <LinkButton external className="h-11 px-5 text-base" href="#parts">See what it does</LinkButton>
            </div>
            {publicSite && <p className="text-sm text-muted-foreground">The website check is free and needs no account.</p>}
            {allowSignup && <p className="text-sm text-muted-foreground">Start with your website address. The first check needs no code.</p>}
          </div>
          <div className="text-sm"><Preview /></div>
        </div>
      </div>

      <main>
        <Band id="who">
          <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="grid content-start gap-4">
              <H2>Does the law apply to you?</H2>
              <p>Very likely, if people in India use your product. The Act sets no minimum size, so a team of ten is covered too.</p>
              <p className="text-muted-foreground">The government may free some startups from parts of it. When we last checked, in December 2026, we found no such order.</p>
            </div>
            <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
              <div className="grid content-start gap-3"><h3 className="text-lg font-semibold">It applies if you</h3><Dots items={COVERED} /></div>
              <div className="grid content-start gap-3"><h3 className="text-lg font-semibold">It leaves out</h3><Dots items={NOT_COVERED} className="text-muted-foreground" /><p className="text-sm text-muted-foreground">From sections 2, 3 and 17 of the Act</p></div>
            </div>
          </div>
        </Band>

        <Band id="parts" tint>
          <div className="grid gap-3"><H2>What Nyasi does</H2><Lead>Six parts that work together. Most are marked with the part of the law they come from. The small screens are examples with made-up data.</Lead></div>
          <div className="@container"><ul className="ruled divide-y overflow-hidden rounded-xl bg-card shadow-xs ring-1 ring-foreground/10">{PARTS.map(([cite, Icon, title, text, Shown, points]) => <Part key={title} {...{ cite, Icon, title, text, Shown, points }} />)}</ul></div>
        </Band>

        <Band id="law">
          <div className="grid gap-3"><H2>What the law asks, and by when</H2><Lead>The Digital Personal Data Protection Act was passed in 2023. Its rules arrived in 2025 and start in three steps.</Lead></div>
          <ol className="grid gap-6 md:grid-cols-3">
            {DATES.map(([when, title, text], i) => <li key={when} className={`grid content-start gap-1.5 border-t-2 pt-4 ${i === 2 ? 'border-primary' : 'border-border'}`}><span className={i === 2 ? 'font-medium text-primary' : 'text-muted-foreground'}>{when}</span><h3 className="text-lg leading-snug font-semibold">{title}</h3><p className="text-muted-foreground">{text}</p></li>)}
          </ol>
          <div className="grid gap-4 pt-6">
            <h3 className="text-xl font-semibold">The highest penalties</h3>
            <dl className="grid gap-x-10 gap-y-6 rounded-xl bg-card p-6 shadow-xs ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-4">{PENALTIES.map(([amount, what]) => <div key={what} className="grid content-start gap-1"><dt className="font-heading text-3xl font-semibold tracking-tight">{amount}</dt><dd className="text-muted-foreground">{what}</dd></div>)}</dl>
            <p className="text-sm text-muted-foreground">These are upper limits from the Act’s Schedule. The Board decides the amount in each case. Read <Out href={LAW[0][1]}>the Act</Out> and <Out href={LAW[1][1]}>the Rules</Out>.</p>
          </div>
          <div className="grid gap-4 pt-6">
            <h3 className="text-xl font-semibold">The {REQUIREMENTS.length} points Nyasi tracks</h3>
            <p className="max-w-2xl text-muted-foreground">Nyasi works out {worked} of them from what you add, and asks you about the other {REQUIREMENTS.length - worked}. Points that do not apply to you are left out of your score. Open a group to read them.</p>
            <div className="grid items-start gap-x-14 border-t md:grid-cols-2">
              {GROUPS.map((g) => {
                const list = REQUIREMENTS.filter((r) => r.group === g.id);
                return <Fold key={g.id} title={g.title} end={list.length}><ul className="grid gap-3">{list.map((r) => <li key={r.id} className="grid gap-0.5"><span className="text-foreground">{r.title}</span><span className="text-sm">{r.cite}</span></li>)}</ul></Fold>;
              })}
            </div>
          </div>
        </Band>

        <Band id="setup" tint>
          <div className="grid gap-3"><H2>How you set it up</H2>{publicSite && <Lead>The website check works right here. For everything else, you run Nyasi on your own computer or server. The steps are <Out href={`${SOURCE}#readme`}>on GitHub</Out>.</Lead>}</div>
          <ol className="grid gap-x-12 gap-y-10 md:grid-cols-2">
            {STEPS.map(([title, text, code, example], i) => (
              <li key={title} className="grid min-w-0 content-start gap-3 border-t-2 border-primary pt-4">
                <h3 className="text-lg leading-snug font-semibold">{i + 1}. {title}</h3>
                <p className="text-muted-foreground">{text}</p>
                {example ? <code className="rounded-lg border bg-card px-3.5 py-2.5 text-[0.8rem] leading-5 text-muted-foreground [overflow-wrap:anywhere]">{code}</code> : <Code text={code} />}
              </li>
            ))}
          </ol>
        </Band>

        <Band id="data">
          <div className="grid gap-3"><H2>Where your data stays</H2><Lead>What stays on your side, what Nyasi keeps, and what other companies receive.{publicSite && ' This is about the full Nyasi, which you run yourself. The website check on this site does not save the address you type or the result.'}</Lead></div>
          <div className="grid gap-x-10 gap-y-10 md:grid-cols-3">
            {CUSTODY.map(([title, items]) => <div key={title} className="grid content-start gap-4"><h3 className="border-b pb-3 text-lg font-semibold">{title}</h3><ul className="grid gap-4 text-muted-foreground">{items.map((x) => { const at = x.indexOf('. ') + 1 || x.length; return <li key={x}><span className="text-foreground">{x.slice(0, at)}</span>{x.slice(at)}</li>; })}</ul></div>)}
          </div>
        </Band>

        <Band id="yours" tint>
          <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="grid content-start gap-4"><H2>What is still up to you</H2><p className="text-muted-foreground">Software cannot do all of this work. Plan for these four yourself.</p></div>
            <dl className="grid gap-x-10 gap-y-7 sm:grid-cols-2">{YOURS.map(([title, text]) => <div key={title} className="grid content-start gap-1.5"><dt className="font-heading text-lg font-semibold">{title}</dt><dd className="text-muted-foreground">{text}</dd></div>)}</dl>
          </div>
        </Band>

        <Band id="questions">
          <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <H2>Questions people ask</H2>
            <div className="border-t">{QUESTIONS.map(([q, a], i) => <Fold key={q} title={q} open={i === 0}><p>{a}</p></Fold>)}</div>
          </div>
          {(publicSite || allowSignup) && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-6 rounded-xl bg-primary p-7 text-primary-foreground sm:p-10">
              <div className="grid gap-1.5"><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Find out where you stand</h2><p className="max-w-lg opacity-90">{publicSite ? 'Type in your website address and see what to fix first.' : 'Type in your website address, and Nyasi fills in the first answers for you.'}</p></div>
              <LinkButton className="h-11 border-transparent bg-primary-foreground px-5 text-base text-primary hover:bg-primary-foreground/90 hover:text-primary dark:bg-primary-foreground dark:hover:bg-primary-foreground/90" external href={publicSite ? '/check' : '/signup'}>{publicSite ? 'Check my website' : 'Create an account'}</LinkButton>
            </div>
          )}
        </Band>
      </main>

      <footer className="border-t bg-sidebar text-sm">
        <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-8 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-3"><span className="flex items-center gap-2.5 font-heading text-base font-semibold"><Logo />Nyasi</span><p className="max-w-sm text-muted-foreground">This is software, not legal advice. Ask a lawyer about the parts that depend on your business.</p><p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">Free and open source.<SourceLink /></p></div>
          {[['On this page', NAV.map(([label, href]) => <a key={href} className="link" href={href}>{label}</a>)], ['The law', LAW.map(([label, href]) => <Out key={href} href={href}>{label}</Out>)], publicSite ? ['Try it', [<a key="check" className="link" href="/check">Check your website</a>, <SourceLink key="code">Get the code</SourceLink>]] : ['Account', [<a key="in" className="link" href="/login">Log in</a>, allowSignup && <a key="up" className="link" href="/signup">Create an account</a>]]].map(([title, links]) => (
            <nav key={title} aria-label={title} className="grid content-start justify-items-start gap-2.5"><h2 className="font-sans font-medium">{title}</h2>{links}</nav>
          ))}
        </div>
      </footer>
    </div>
  );
}
