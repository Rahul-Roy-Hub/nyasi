import { Building2Icon } from 'lucide-react';
import { ActionForm, Lines, Submit } from '@/components/client';
import { Area, Empty, Field, Head, Id, Mark, Panel, Row, Rows, Section, Tick } from '@/components/kit';
import { vendors } from '@/lib/map.js';
import { requireUser } from '@/lib/session.js';
import { addVendor, saveVendor } from './actions.js';

export const metadata = { title: 'Vendors' };

const missing = (v) => [!(v.contract && v.security_clause) && 'contract', !v.country && 'country', !v.erasure && 'deletion method'].filter(Boolean);

function vendorLine(v) {
  const left = missing(v);
  return {
    id: v.id,
    title: v.name,
    about: v.purpose || 'No purpose yet',
    end: <Mark status={left.length === 0 ? 'met' : left.length < 3 ? 'partial' : 'gap'}>{left.length ? `Needs ${left.join(', ')}` : 'Complete'}</Mark>,
    body: (
      <>
        {v.seen && <p className="text-muted-foreground">Seen in <code>{v.seen}</code></p>}
        <ActionForm action={saveVendor}>
          <Id value={v.id} />
          <Field label="What they do for you" name="purpose" defaultValue={v.purpose} />
          <Field label="Country where the data is stored" name="country" defaultValue={v.country ?? ''} hint={v.home ? `The company is based in: ${v.home}. Check your account for the storage region.` : undefined} />
          <Area label="How you delete one person’s data there" name="erasure" rows={2} defaultValue={v.erasure ?? ''} placeholder="Dashboard, Customers, Delete. Or the API call you use." />
          <Tick name="contract" defaultChecked={Boolean(v.contract)} label="There is a contract" hint="Accepted online terms that cover data processing count. Act s.8(2)" />
          <Tick name="security" defaultChecked={Boolean(v.security_clause)} label="It makes them protect the data" hint="Rule 6(1)(f)" />
          <Submit>Save</Submit>
        </ActionForm>
        <ActionForm action={saveVendor}><Id value={v.id} /><Submit variant="ghost" size="sm" className="-ml-2.5 text-muted-foreground" name="use" value="no">We do not use this vendor</Submit></ActionForm>
      </>
    ),
  };
}

export default async function VendorsPage() {
  const { db, org } = await requireUser();
  const all = await vendors(db, org.id, true);
  const used = all.filter((v) => v.status !== 'dismissed');
  const unused = all.filter((v) => v.status === 'dismissed');
  return (
    <>
      <Head title="Vendors" lead="Companies that handle personal data for you. You stay responsible for what they do with it." />
      {used.length ? <Lines items={used.map(vendorLine)} /> : <Empty icon={Building2Icon}>No vendors yet. The website check finds some, and a scan of your code finds most.</Empty>}

      <Panel className="mt-10" title="Add a vendor">
        <ActionForm action={addVendor} className="max-w-2xl" clear>
          <Field label="Name" name="name" maxLength={100} required />
          <Field label="What they do for you" name="purpose" placeholder="Delivers orders" />
          <Field label="Country where the data is stored" name="country" />
          <Submit>Add vendor</Submit>
        </ActionForm>
      </Panel>

      {unused.length > 0 && (
        <Section title="Not used">
          <Rows>{unused.map((v) => <Row key={v.id} cite="Set aside" title={v.name} end={<ActionForm action={saveVendor}><Id value={v.id} /><Submit variant="ghost" size="sm" name="use" value="yes">Add back</Submit></ActionForm>} />)}</Rows>
        </Section>
      )}
    </>
  );
}
