import { Grid, Section } from '@/components/kit';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { requireUser } from '@/lib/session.js';
import { dayTime } from '@/lib/util.js';

export const metadata = { title: 'Activity' };

export default async function ActivityPage() {
  const { db, org } = await requireUser();
  const rows = await db.all('select * from nyasi.audit where org_id = ? order by id desc limit 300', org.id);
  return (
    <Section title="Activity" lead={`The last ${rows.length} changes made in this workspace.`}>
      <Grid head={['When', 'Who', 'What']}><TableBody>{rows.map((r) => <TableRow key={r.id}><TableCell className="text-muted-foreground">{dayTime(r.at)}</TableCell><TableCell>{r.actor}</TableCell><TableCell className="min-w-56 whitespace-normal">{r.action}</TableCell></TableRow>)}</TableBody></Grid>
    </Section>
  );
}
