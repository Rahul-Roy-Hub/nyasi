import Link from 'next/link';
import { GlobeIcon } from 'lucide-react';
import { ActionForm, Reveal, Submit } from '@/components/client';
import { Empty, Field, Head, LinkButton, Panel, Row, Rows, Section } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { Findings, Page, Score, short } from '@/components/website';
import { DEADLINE } from '@/law/requirements.js';
import { settingsOf } from '@/lib/db.js';
import { vendors } from '@/lib/map.js';
import { requireUser } from '@/lib/session.js';
import { day, dayTime, plural } from '@/lib/util.js';
import { isOwn } from '@/lib/website.js';
import { addFound, checkSite } from './actions.js';

export const metadata = { title: 'Website check' };

export default async function WebsitePage() {
  const { db, org } = await requireUser();
  const s = settingsOf(org);
  const r = s.website;
  const listed = new Map(r ? (await vendors(db, org.id, true)).map((v) => [v.name, v.status === 'dismissed' ? 'You marked this as not used' : 'On your vendor list']) : []);
  const own = r && isOwn(r, s.site);
  const fresh = r?.vendors.filter((v) => !listed.has(v.name)) || [];
  return (
    <>
      <Head title="Website check" lead={r ? <>Last check: {short(r.url)}, {dayTime(r.at)}</> : 'What your public pages show, and what is missing.'} />
      <Panel>
        <ActionForm action={checkSite} className="max-w-2xl items-end sm:grid-cols-[minmax(0,1fr)_max-content] sm:gap-3">
          <Field label="Website address" name="url" inputMode="url" autoComplete="url" placeholder="https://example.com" defaultValue={r?.url || s.site} maxLength={2000} required />
          <Submit>{r ? 'Check again' : 'Check my website'}</Submit>
        </ActionForm>
        <p className="text-muted-foreground">Nyasi opens your home page and a few linked pages, such as privacy, contact and sign-up. It sends no forms and stores none of the text apart from short quotes. This takes up to half a minute.</p>
      </Panel>

      {!r && <div className="mt-10"><Empty icon={GlobeIcon}>Nothing checked yet. Enter your website above.</Empty></div>}

      {r && (
        <div className="mt-10">
          <Score r={r}>
            <p className="text-muted-foreground">{own ? <>This result counts on your <Link className="link" href="/dashboard">Overview</Link>.</> : <>This result does not count on your Overview, because your website in <Link className="link" href="/dashboard/settings">Settings</Link> is {short(s.site)}.</>}</p>
          </Score>
        </div>
      )}

      {r && <Findings r={r} guide />}

      {r?.forms.length > 0 && (
        <Section title="What your forms ask for" lead="Each item needs a reason on your notice. If nothing needs it, stop asking." action={<LinkButton href="/dashboard/consent/purpose/new">Add a purpose</LinkButton>}>
          <Rows>{r.forms.map((f) => <Row key={f.url} cite={<Page url={f.url} />} title={f.data.join(', ')} end={f.high.length > 0 && <Badge variant="destructive">High risk</Badge>} />)}</Rows>
        </Section>
      )}

      {r?.vendors.length > 0 && (
        <Section title="Outside services on your site" lead={own ? 'They may receive your visitors’ data, so they belong on your vendor list.' : undefined}>
          <Rows>{r.vendors.map((v) => <Row key={v.id} cite={own ? listed.get(v.name) || 'Not on your list' : 'Outside service'} title={v.name}><p>{v.how === 'page' ? 'Seen on' : 'Mentioned in your site’s code:'} <Page url={v.url} /></p></Row>)}</Rows>
          {own && <div className="mt-4">{fresh.length > 0 ? <ActionForm action={addFound}><Submit>Add {plural(fresh.length, 'service')} to my vendors</Submit></ActionForm> : <LinkButton href="/dashboard/vendors">Open Vendors</LinkButton>}</div>}
          {r.outside.length > 0 && <Reveal label="Other addresses your pages load from" className="mt-3"><p>{r.outside.join(', ')}</p></Reveal>}
        </Section>
      )}

      {r && (
        <Panel className="mt-10" title="What a website cannot show" lead="Nobody can tell from outside what your database holds, how long you keep it, or who can open it. Scan your code for that.">
          <LinkButton href="/dashboard/map" className="justify-self-start">Scan your code</LinkButton>
          <p className="text-muted-foreground">“To fix” means Nyasi did not see it on the pages it read. It is not a finding that you broke the law. Most of these duties apply from {day(DEADLINE)}.</p>
        </Panel>
      )}
    </>
  );
}
