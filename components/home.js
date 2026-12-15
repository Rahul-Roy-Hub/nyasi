// The small example screens on the home page. The people, companies and results in them are made up.

import { CheckIcon, ClockIcon } from 'lucide-react';
import { Mark } from '@/components/kit';
import { Card, CardContent } from '@/components/ui/card';
import { BOARD_REPORT_HOURS, CERTIN_HOURS, requirement } from '@/law/requirements.js';
import { LOOKS } from '@/lib/website.js';

const Example = ({ title, end, children }) => (
  <figure className="min-w-0">
    <Card className="gap-3 py-4 shadow-sm [--card-spacing:--spacing(4)]">
      <CardContent className="grid gap-3 text-sm">
        <figcaption className="flex items-baseline justify-between gap-3 border-b pb-2.5"><span className="font-medium">{title}</span><span className="text-xs whitespace-nowrap text-muted-foreground">{end || 'Example'}</span></figcaption>
        {children}
      </CardContent>
    </Card>
  </figure>
);
const Lines = ({ items }) => <ul className="grid gap-2.5">{items.map(([text, end]) => <li key={text} className="flex items-start justify-between gap-3"><span className="min-w-0 leading-5">{text}</span><span className="shrink-0">{end}</span></li>)}</ul>;

const look = (id) => LOOKS.find((l) => l.id === id).title;
export const WebsiteExample = () => (
  <Example title="chaiandco.example">
    <Lines items={[
      [look('trackers'), <Mark key="m" status="gap">To fix</Mark>],
      [look('notice'), <Mark key="m" status="gap">To fix</Mark>],
      [look('contact'), <Mark key="m" status="met">Fine</Mark>],
      [look('secure'), <Mark key="m" status="met">Fine</Mark>],
    ]} />
  </Example>
);

const TABLES = [['customers', 'Contact details', 'full_name, mobile, email'], ['addresses', 'Contact details', 'address_line_1, city, pincode'], ['wholesale_kyc', 'Government ID', 'aadhaar_number, pan']];
export const MapExample = () => (
  <Example title="Where personal data lives">
    <ul className="grid gap-2.5">
      {TABLES.map(([table, kind, columns]) => <li key={table} className="grid gap-0.5"><span className="flex flex-wrap justify-between gap-x-3"><code>{table}</code><span className="text-muted-foreground">{kind}</span></span><code className="text-xs text-muted-foreground">{columns}</code></li>)}
    </ul>
    <p className="border-t pt-2.5 text-muted-foreground">Goes to Razorpay, MSG91 and Google Analytics</p>
  </Example>
);

const Switch = ({ on }) => <span className={`mt-0.5 flex h-5 w-9 shrink-0 rounded-full border p-0.5 ${on ? 'justify-end border-primary bg-primary' : 'border-input'}`}><span className={`size-3.5 rounded-full ${on ? 'bg-primary-foreground' : 'bg-input'}`} /></span>;
export const NoticeExample = () => (
  <Example title="Your data, your choice" end="English, हिन्दी, தமிழ்">
    <ul className="grid gap-3">
      {[['Send offers on WhatsApp', 'Name, phone number', true], ['Improve this website', 'Pages viewed, IP address', false]].map(([title, data, on]) => (
        <li key={title} className="flex items-start justify-between gap-3"><span className="grid gap-0.5"><span className="leading-5 font-medium">{title}</span><span className="text-xs text-muted-foreground">Data used: {data}</span></span><Switch on={on} /><span className="sr-only">{on ? 'On' : 'Off'}</span></li>
      ))}
    </ul>
    <div className="grid grid-cols-2 gap-2 text-center font-medium text-primary" aria-hidden="true"><span className="rounded-md border border-primary/40 py-1.5">Decline all</span><span className="rounded-md border border-primary/40 py-1.5">Agree to all</span></div>
  </Example>
);

export const RequestExample = () => (
  <Example title="Access request R-7K2M" end="26 days left">
    <ul className="grid gap-2.5">
      {[['Confirmed by the link in their email', true], ['Find them in customers', true], ['Find them in addresses', false]].map(([text, done]) => (
        <li key={text} className="flex gap-2.5"><span className={`mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border ${done ? 'border-success/30 bg-success-soft text-success' : 'border-input'}`}>{done && <CheckIcon className="size-3" aria-hidden="true" />}</span><span className="leading-5">{text}<span className="sr-only">{done ? ', done' : ', to do'}</span></span></li>
      ))}
    </ul>
    <code className="rounded-md bg-muted px-3 py-2 text-xs leading-5">SELECT address_line_1, city, pincode FROM addresses WHERE customer_id = :customer_id;</code>
  </Example>
);

export const BreachExample = () => (
  <Example title="Order list sent to the wrong partner" end="Practice">
    <p className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><ClockIcon className="size-5 text-warning" aria-hidden="true" />66 h 59 min left</p>
    <Lines items={[
      ['CERT-In, for a cyber incident', `${CERTIN_HOURS} hours`], ['First report to the Board', 'Without delay'], ['Message to the people affected', 'Without delay'], ['Full report to the Board', `${BOARD_REPORT_HOURS} hours`],
    ].map(([text, when]) => [text, <span key="w" className="text-muted-foreground">{when}</span>])} />
  </Example>
);

export const ReportExample = () => (
  <Example title="Shared with Acme procurement" end="Link ends in 30 days">
    <ul className="grid gap-3">
      {[['consent.proof', 'met', 'Checked by Nyasi'], ['security.backup', 'met', 'Stated by the company'], ['consent.languages', 'partial', 'Checked by Nyasi']].map(([id, status, source]) => (
        <li key={id} className="flex items-start justify-between gap-3"><span className="grid gap-0.5"><span className="leading-5">{requirement(id).title}</span><span className="text-xs text-muted-foreground">{source}</span></span><span className="shrink-0"><Mark status={status} /></span></li>
      ))}
    </ul>
  </Example>
);
