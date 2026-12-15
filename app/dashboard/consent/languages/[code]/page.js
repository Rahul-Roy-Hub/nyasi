import { notFound } from 'next/navigation';
import { TriangleAlertIcon } from 'lucide-react';
import { ActionForm, Submit } from '@/components/client';
import { Grid, Id, Section } from '@/components/kit';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { language } from '@/law/requirements.js';
import { purposes } from '@/lib/consent.js';
import { requireUser } from '@/lib/session.js';
import { STRINGS } from '@/public/sdk/strings.js';
import { saveLanguage } from '../../actions.js';

export const metadata = { title: 'Translate' };

export default async function LanguagePage({ params }) {
  const lang = language((await params).code);
  if (!lang || lang.code === 'en') notFound();
  const { db, org } = await requireUser();
  const list = await purposes(db, org.id);
  const row = (name, english, value) => (
    <TableRow key={name} className="hover:bg-transparent">
      <TableCell className="w-1/2 leading-5 whitespace-normal">{english}</TableCell>
      <TableCell className="min-w-56"><Input name={name} defaultValue={value || ''} lang={lang.code} dir={lang.rtl ? 'rtl' : undefined} aria-label={`${lang.name} for: ${english}`} maxLength={500} className="h-9 bg-background dark:bg-background" /></TableCell>
    </TableRow>
  );
  return (
    <Section title={lang.name} lead={`Ask someone who speaks ${lang.name} well to write or check these. ${STRINGS[lang.code] ? 'Nyasi has draft button labels in this language, and they need the same check.' : 'The kit has no button labels in this language yet, so buttons appear in English. Add them in public/sdk/strings.js.'}`}>
      <ActionForm action={saveLanguage} className="gap-7">
        <Id name="code" value={lang.code} />
        {list.map((p) => (
          <div key={p.id} className="grid gap-2.5">
            <h3 className="font-sans font-medium">{p.words.en.title}</h3>
            {p.words[lang.code]?.stale && <Alert variant="warning" role="note"><TriangleAlertIcon aria-hidden="true" /><AlertDescription>The English has changed since this was translated. Check it and save.</AlertDescription></Alert>}
            <Grid head={['English', lang.name]}>
              <TableBody>
                {row(`title_${p.id}`, p.words.en.title, p.words[lang.code]?.title)}
                {row(`service_${p.id}`, p.words.en.service, p.words[lang.code]?.service)}
                {p.items.map((item, i) => row(`item_${p.id}_${i}`, item, p.words[lang.code]?.items?.[i]))}
              </TableBody>
            </Grid>
          </div>
        ))}
        <Submit>Save {lang.name}</Submit>
      </ActionForm>
    </Section>
  );
}
