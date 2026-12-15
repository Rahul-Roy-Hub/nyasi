import { notFound } from 'next/navigation';
import { ActionForm, Confirm, Submit } from '@/components/client';
import { Area, Field, Id, LinkButton, Panel, Select, Tick } from '@/components/kit';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { BASES } from '@/law/requirements.js';
import { purposes } from '@/lib/consent.js';
import { labelsHeld } from '@/lib/map.js';
import { requireUser } from '@/lib/session.js';
import { deletePurpose, savePurpose } from '../../actions.js';

export const metadata = { title: 'Purpose' };

export default async function PurposePage({ params }) {
  const { id } = await params;
  const { db, org } = await requireUser();
  const p = id === 'new' ? null : (await purposes(db, org.id)).find((x) => x.id === id);
  if (id !== 'new' && !p) notFound();
  const choices = [...new Set([...await labelsHeld(db, org.id), ...(p?.items || [])])].sort();
  return (
    <>
      <Panel title={p ? p.words.en.title : 'New purpose'}>
        <ActionForm action={savePurpose} className="max-w-2xl">
          <Id value={id} />
          <Field label="Name" name="title" defaultValue={p?.words.en.title} maxLength={80} placeholder="Send offers on WhatsApp" required />
          <Area label="What the person gets" name="service" rows={2} defaultValue={p?.words.en.service} maxLength={300} placeholder="Discounts and new products, about twice a month" hint="Plain words. Rule 3 asks you to describe the goods or service this makes possible." required />
          {choices.length > 0 && <FieldSet className="gap-2.5"><FieldLegend variant="label">Data used</FieldLegend><div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">{choices.map((c) => <Tick key={c} name="item" value={c} defaultChecked={p?.items.includes(c)} label={c} />)}</div></FieldSet>}
          <Field label={choices.length ? 'Other data' : 'Data used'} name="more" hint="Separate with commas. List only what this purpose truly needs." />
          <Select label="Legal ground" name="basis" defaultValue={p?.basis || 'consent'} options={BASES.map((b) => [b.id, `${b.label} (${b.cite})`])} hint="Pick consent unless you are sure another one fits." />
          <Tick name="needed" defaultChecked={Boolean(p?.needed)} label="The service cannot work without this" hint="Shown next to the choice, so people know what saying no means." />
          <div className="flex flex-wrap gap-2"><Submit>Save purpose</Submit><LinkButton variant="ghost" href="/dashboard/consent">Cancel</LinkButton></div>
        </ActionForm>
      </Panel>
      {p && (
        <Panel className="mt-6" title="Delete" lead="The live notice keeps this purpose until you publish a new version. Past consent stays in the log.">
          <ActionForm action={deletePurpose}><Id value={p.id} /><Confirm ask="Delete this purpose?" detail={`“${p.words.en.title}” and its translations are removed from here.`} yes="Delete it">Delete purpose</Confirm></ActionForm>
        </Panel>
      )}
    </>
  );
}
