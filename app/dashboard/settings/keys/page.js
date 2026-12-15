import { ActionForm, Code, Confirm, Submit } from '@/components/client';
import { Field, Grid, Id, Panel } from '@/components/kit';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { requireUser } from '@/lib/session.js';
import { day } from '@/lib/util.js';
import { createKey, replaceIdentity, revokeKey, showIdentity } from '../actions.js';

export const metadata = { title: 'Keys' };

export default async function KeysPage() {
  const { db, org } = await requireUser();
  const keys = await db.all('select * from nyasi.secret_keys where org_id = ? order by revoked_at is not null, created_at desc', org.id);
  return (
    <div className="grid gap-6">
      <Panel title="Public key" lead="Goes in your website and app. It is safe for anyone to see."><Code text={org.public_key} /></Panel>

      <Panel title="Secret keys" lead="For your servers only. A secret key can read every person’s choices.">
        {keys.length > 0 && (
          <Grid head={['Used in', 'Ends with', 'Created', 'Last used', '']}>
            <TableBody>
              {keys.map((k) => (
                <TableRow key={k.id} className={k.revoked_at ? 'text-muted-foreground' : undefined}><TableCell className={k.revoked_at ? 'line-through' : 'font-medium'}>{k.label}</TableCell><TableCell><code>{k.hint}</code></TableCell><TableCell>{day(k.created_at)}</TableCell><TableCell>{day(k.used_at) || 'Never'}</TableCell>
                  <TableCell className="text-right">{k.revoked_at ? 'Switched off' : <ActionForm action={revokeKey} className="justify-items-end"><Id value={k.id} /><Confirm ask={`Switch off the key for ${k.label}?`} detail="Anything using it will stop working. This cannot be undone." yes="Switch off" size="sm">Switch off</Confirm></ActionForm>}</TableCell></TableRow>
              ))}
            </TableBody>
          </Grid>
        )}
        {!keys.length && <p className="text-muted-foreground">No secret keys yet.</p>}
        <ActionForm action={createKey} className="max-w-md" clear><Field label="Where will it be used?" name="label" maxLength={60} placeholder="Production API server" required /><Submit>Create secret key</Submit></ActionForm>
      </Panel>

      <Panel title="Identity secret" lead="Your server uses it to sign user IDs, so nobody can change another person’s choices. Keep it out of websites and apps.">
        <div className="flex flex-wrap items-start gap-2">
          <ActionForm action={showIdentity} className="min-w-0"><Submit variant="outline">Show identity secret</Submit></ActionForm>
          <ActionForm action={replaceIdentity}><Confirm ask="Replace the identity secret?" detail="Signed-in people cannot save choices until you update your server with the new one." yes="Replace it">Replace</Confirm></ActionForm>
        </div>
      </Panel>
    </div>
  );
}
