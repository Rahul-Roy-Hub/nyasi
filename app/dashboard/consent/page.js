import Link from 'next/link';
import { PlusIcon, SquareCheckIcon, TriangleAlertIcon } from 'lucide-react';
import { ActionForm, Submit } from '@/components/client';
import { Empty, LinkButton, Panel, Row, Rows, Section } from '@/components/kit';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { BASES, LANGUAGES, language } from '@/law/requirements.js';
import { currentNotice, languagesReady, noticeProblems, purposes, unpublished } from '@/lib/consent.js';
import { labelsHeld } from '@/lib/map.js';
import { requireUser } from '@/lib/session.js';
import { day, plural } from '@/lib/util.js';
import { publish } from './actions.js';

export const metadata = { title: 'Consent' };

export default async function PurposesPage() {
  const { app, db, org } = await requireUser();
  const list = await purposes(db, org.id);
  const notice = await currentNotice(db, org.id);
  const problems = await noticeProblems(db, org);
  const changed = list.length > 0 && await unpublished(db, org, app.baseUrl);
  const named = new Set(list.flatMap((p) => p.items));
  const unnamed = (await labelsHeld(db, org.id)).filter((l) => !named.has(l));
  const ready = languagesReady(list);
  const extra = ready.filter((c) => c !== 'en').length;
  const dropped = (notice?.content.languages || []).filter((c) => c !== 'en' && !ready.includes(c)).map((c) => language(c).name);
  const add = <LinkButton variant={list.length ? 'outline' : 'default'} href="/dashboard/consent/purpose/new"><PlusIcon data-icon="inline-start" />Add a purpose</LinkButton>;
  return (
    <>
      <Section title="Purposes" lead="A purpose is one reason you use personal data. People say yes or no to each one separately." action={list.length > 0 && add}>
        {list.length ? (
          <Rows>
            {list.map((p) => (
              <Row key={p.id} cite={BASES.find((b) => b.id === p.basis)?.cite} title={p.words.en.title} href={`/dashboard/consent/purpose/${p.id}`} end={<Badge variant={p.basis === 'consent' ? 'secondary' : 'outline'}>{p.basis === 'consent' ? 'Asks first' : 'Informs only'}</Badge>}>
                <p>{p.words.en.service}</p><p>Uses: {p.items.join(', ')}</p>
              </Row>
            ))}
          </Rows>
        ) : <Empty icon={SquareCheckIcon} action={add}>No purposes yet. Start with the main thing your product does, such as “Deliver your order”.</Empty>}
      </Section>

      {unnamed.length > 0 && list.length > 0 && (
        <Alert variant="warning" role="note" className="mt-5 px-4 py-3">
          <TriangleAlertIcon aria-hidden="true" /><AlertTitle>Data you hold that no purpose mentions</AlertTitle>
          <AlertDescription><p>{unnamed.join(', ')}.</p><p>Add each one to the purpose it serves. If nothing needs it, stop collecting it.</p></AlertDescription>
        </Alert>
      )}

      <Panel className="mt-10" title="Publish" lead={notice && `Version ${notice.version} has been live since ${day(notice.published_at)}, in ${plural(notice.content.languages.length, 'language')}.`}>
        {problems.length > 0 ? <div className="grid gap-2"><p>Before you can publish:</p><ul className="grid list-disc gap-1 pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>
          : !changed ? <p>The live version matches what is here.</p> : (
            <>
              <p className="max-w-2xl">The new version will be in {plural(extra + 1, 'language')} of {LANGUAGES.length}. People are asked again only about purposes whose English wording, data or legal ground has changed.</p>
              {dropped.length > 0 && <Alert variant="warning" role="note"><TriangleAlertIcon aria-hidden="true" /><AlertDescription><p>{dropped.join(', ')} will drop out of the notice until the translation is finished. <Link className="link" href="/dashboard/consent/languages">Finish it first</Link></p></AlertDescription></Alert>}
              <ActionForm action={publish}><Submit>Publish version {(notice?.version || 0) + 1}</Submit></ActionForm>
            </>
          )}
      </Panel>
    </>
  );
}
