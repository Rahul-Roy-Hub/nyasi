import { LanguagesIcon } from 'lucide-react';
import { Empty, Mark, Row, Rows, Section } from '@/components/kit';
import { LANGUAGES } from '@/law/requirements.js';
import { currentNotice, languagesReady, purposes } from '@/lib/consent.js';
import { requireUser } from '@/lib/session.js';

export const metadata = { title: 'Languages' };

export default async function LanguagesPage() {
  const { db, org } = await requireUser();
  const list = await purposes(db, org.id);
  const ready = languagesReady(list);
  const live = (await currentNotice(db, org.id))?.content.languages || [];
  const state = ({ code }) => {
    if (list.some((p) => p.words[code]?.stale)) return ['partial', 'English has changed'];
    if (ready.includes(code)) return ['met', live.includes(code) ? 'Live' : 'Ready to publish'];
    return list.some((p) => p.words[code]) ? ['partial', 'Unfinished'] : ['na', 'Not started'];
  };
  return (
    <Section title="Languages" lead="People must be able to read the notice in English or any of the 22 languages in the Eighth Schedule (Act s.5(3) and s.6(3)). Start with the languages your customers use most.">
      {list.length ? (
        <Rows>
          {LANGUAGES.filter((l) => l.code !== 'en').map((l) => {
            const [status, text] = state(l);
            return <Row key={l.code} cite={l.native} citeProps={{ lang: l.code, dir: l.rtl ? 'rtl' : undefined }} title={l.name} href={`/dashboard/consent/languages/${l.code}`} end={<Mark status={status}>{text}</Mark>} />;
          })}
        </Rows>
      ) : <Empty icon={LanguagesIcon}>Add your purposes in English first.</Empty>}
    </Section>
  );
}
