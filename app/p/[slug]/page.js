import { notFound } from 'next/navigation';
import { Bare } from '@/components/bare';
import { ActionForm, Submit } from '@/components/client';
import { Area, Field, Id } from '@/components/kit';
import { FieldDescription, FieldLegend, FieldSet } from '@/components/ui/field';
import { REQUEST_TYPES } from '@/law/requirements.js';
import { getApp } from '@/lib/app.js';
import { choicesLink, currentNotice } from '@/lib/consent.js';
import { settingsOf } from '@/lib/db.js';
import { STRINGS } from '@/public/sdk/strings.js';
import { ask } from './actions.js';

export const metadata = { title: { absolute: 'Your data requests' } };

export default async function AskPage({ params }) {
  const { db } = getApp();
  const org = await db.get('select * from nyasi.orgs where slug = ?', (await params).slug);
  if (!org) notFound();
  const s = settingsOf(org);
  const choices = choicesLink(s);
  const asks = (await currentNotice(db, org.id))?.content.purposes.some((p) => p.basis === 'consent');
  return (
    <Bare top={org.name} title="Your data, your request" lead={`Ask ${org.name} to show, correct or delete the personal data it holds about you. It is free, and you will get a reply within ${s.replyDays} days.`}>
      {asks && <p className="rounded-lg bg-muted px-3.5 py-2.5">Only want to change what you agreed to? {choices ? <><a className="link" href={choices}>Open your choices on {new URL(choices).hostname}</a>, in the browser you used before.</> : <>Open {org.name} in the browser or app you used before, and choose “{STRINGS.en.choices}”.</>}</p>}
      <ActionForm action={ask}>
        <Id name="slug" value={org.slug} />
        {/* Plain radio buttons, so this page works on slow phones before any script arrives. */}
        <FieldSet className="gap-2">
          <FieldLegend variant="label">What would you like?</FieldLegend>
          {REQUEST_TYPES.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 leading-5 transition-colors hover:bg-muted/50 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <input type="radio" name="type" value={t.id} required className="mt-0.5 size-4 shrink-0 accent-primary outline-none" />{t.label}
            </label>
          ))}
        </FieldSet>
        <Field label="Your email" name="email" type="email" autoComplete="email" hint={`Use ${s.findBy}. We will email you a link to confirm it is you.`} required />
        <Field label="Account or order number" name="person" maxLength={200} hint="If you have one. It helps us find your data." />
        <Area label="Details" name="details" rows={4} maxLength={4000} hint="For a correction, say what is wrong and what it should be. For a complaint, say what happened." />
        <FieldSet className="nominee">
          <FieldLegend variant="label">Who are you nominating?</FieldLegend>
          <FieldDescription>They can act for you if you die or can no longer act for yourself.</FieldDescription>
          <Field label="Their name" name="nomineeName" maxLength={120} /><Field label="Their phone or email" name="nomineeContact" maxLength={254} /><Field label="Their relation to you" name="nomineeRelation" maxLength={60} />
        </FieldSet>
        <div className="absolute -left-[9999px]" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <Submit className="h-10 w-full">Send request</Submit>
      </ActionForm>
      <div className="grid gap-1.5 border-t pt-5">
        <h2 className="text-base font-semibold">Other ways to reach us</h2>
        <p>{[s.contactName, s.contactPhone].filter(Boolean).join(', ')}{s.contactEmail && <>{(s.contactName || s.contactPhone) && ', '}<a className="link" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></>}</p>
        <p className="text-muted-foreground">If you are unhappy with our answer, you can complain to the <a className="link" href={s.boardUrl} rel="noreferrer">Data Protection Board of India</a>.</p>
      </div>
    </Bare>
  );
}
