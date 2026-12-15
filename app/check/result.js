import { Arrive, Print, Reveal } from '@/components/client';
import { GitHubMark, LinkButton, Row, Rows, Section, SOURCE } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { Findings, Page, Score, short } from '@/components/website';
import { DEADLINE } from '@/law/requirements.js';
import { day, dayTime } from '@/lib/util.js';

export const Result = ({ r }) => (
  <Arrive label={`Result for ${short(r.url)}`} className="border-t pt-7">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="grid gap-0.5"><h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{short(r.url)}</h2><p className="text-muted-foreground">Checked {dayTime(r.at)}</p></div>
      <Print />
    </div>
    <Score r={r} />
    <Findings r={r} />

    {r.forms.length > 0 && (
      <Section title="What the forms ask for" lead="Each item needs a reason on your notice. If nothing needs it, stop asking.">
        <Rows>{r.forms.map((f) => <Row key={f.url} cite={<Page url={f.url} />} title={f.data.join(', ')} end={f.high.length > 0 && <Badge variant="destructive">High risk</Badge>} />)}</Rows>
      </Section>
    )}
    {r.vendors.length > 0 && (
      <Section title="Outside services on the site" lead="They may receive your visitors’ data, so keep a list of them.">
        <Rows>{r.vendors.map((v) => <Row key={v.id} cite="Outside service" title={v.name}><p>{v.how === 'page' ? 'Seen on' : 'Mentioned in the site’s code:'} <Page url={v.url} /></p></Row>)}</Rows>
        {r.outside.length > 0 && <Reveal label="Other addresses the pages load from" className="mt-3"><p>{r.outside.join(', ')}</p></Reveal>}
      </Section>
    )}

    <div className="mt-10 grid gap-3 rounded-lg bg-muted px-4 py-4">
      <p>“To fix” means Nyasi did not see it on the pages it read. It is not a finding that you broke the law, and not legal advice. Most of these duties apply from {day(DEADLINE)}.</p>
      <p className="text-muted-foreground">The full Nyasi helps you put these right, with a consent notice, a data request page and a scan of your code. It is free, and you run it yourself.</p>
      <div className="flex flex-wrap gap-2.5 print:hidden"><LinkButton variant="default" external href="/#parts">See what it does</LinkButton><LinkButton external href={SOURCE} target="_blank" rel="noreferrer"><GitHubMark data-icon="inline-start" />Get the code</LinkButton></div>
    </div>
  </Arrive>
);
