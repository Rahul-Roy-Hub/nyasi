import { MailIcon, SendIcon } from 'lucide-react';
import { ActionForm, Code, Lines, Submit } from '@/components/client';
import { Empty, Grid, Id, LinkButton, Section } from '@/components/kit';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { requireUser } from '@/lib/session.js';
import { dayTime } from '@/lib/util.js';
import { mailSent, sendNow } from '../actions.js';

export const metadata = { title: 'Outbox' };

const line = (m) => ({
  id: m.id,
  title: m.subject,
  about: <>To {m.to_email}{m.error && <span className="text-destructive">. {m.error}</span>}</>,
  end: <span className="text-muted-foreground">{dayTime(m.created_at)}</span>,
  body: (
    <>
      <Code wrap text={m.body} />
      <div className="flex flex-wrap items-start gap-2">
        <LinkButton external href={`mailto:${encodeURIComponent(m.to_email)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`}><MailIcon data-icon="inline-start" />Open in my mail app</LinkButton>
        <ActionForm action={mailSent}><Id value={m.id} /><Submit>Mark as sent</Submit></ActionForm>
      </div>
    </>
  ),
});

export default async function OutboxPage() {
  const { app, db, org } = await requireUser();
  const waiting = await db.all('select * from nyasi.outbox where org_id = ? and sent_at is null order by created_at', org.id);
  const sent = await db.all('select * from nyasi.outbox where org_id = ? and sent_at is not null order by sent_at desc limit 50', org.id);
  return (
    <>
      <Section title="Waiting" lead={app.smtpUrl ? `Emails go out every minute from ${app.mailFrom}. One that the mail server refuses stays here until you try again.` : 'No mail server is connected, so nothing is sent by itself. Copy each email into your own mailbox and mark it as sent. The README shows how to connect a free mail account.'}
        action={waiting.length > 0 && app.smtpUrl && <ActionForm action={sendNow}><Submit variant="outline"><SendIcon data-icon="inline-start" />Try sending now</Submit></ActionForm>}>
        {waiting.length ? <Lines items={waiting.map(line)} /> : <Empty icon={MailIcon}>Nothing is waiting.</Empty>}
      </Section>
      {sent.length > 0 && (
        <Section title="Sent" lead="Addresses and text are cleared 30 days after sending.">
          <Grid head={['Subject', 'To', 'Sent']}><TableBody>{sent.map((m) => <TableRow key={m.id}><TableCell className="min-w-56 whitespace-normal">{m.subject}</TableCell><TableCell>{m.to_email || 'Address cleared'}</TableCell><TableCell className="text-muted-foreground">{dayTime(m.sent_at)}</TableCell></TableRow>)}</TableBody></Grid>
        </Section>
      )}
    </>
  );
}
