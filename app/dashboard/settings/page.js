import { ActionForm, Submit } from '@/components/client';
import { Area, Field, Pair, Panel, Select, Tick } from '@/components/kit';
import { settingsOf } from '@/lib/db.js';
import { requireUser } from '@/lib/session.js';
import { saveAll } from './actions.js';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const { app, org } = await requireUser();
  const s = settingsOf(org);
  return (
    <ActionForm action={saveAll} className="max-w-3xl">
      <Panel title="Company">
        <Pair><Field label="Company name" name="name" defaultValue={org.name} maxLength={120} required /><Field label="Website" name="site" defaultValue={s.site} placeholder="https://example.com" /></Pair>
      </Panel>

      <Panel title="Privacy contact" lead="Shown on the notice, the request page and every reply (Rule 9). It does not have to be a lawyer.">
        <Field label="Name or role" name="contactName" defaultValue={s.contactName} />
        <Pair><Field label="Email" name="contactEmail" type="email" defaultValue={s.contactEmail} /><Field label="Phone" name="contactPhone" type="tel" defaultValue={s.contactPhone} /></Pair>
      </Panel>

      <Panel title="Requests">
        <Field label="Promise a reply within (days)" name="replyDays" type="number" min={1} max={90} defaultValue={s.replyDays} hint="Shown on the request page. 90 days is the most Rule 14(3) allows for complaints." required />
        <Field label="People are found by" name="findBy" defaultValue={s.findBy} hint="Finishes the sentence “Use …” on the request page." />
        <Tick name="portalLinked" defaultChecked={s.portalLinked} label="Our website links to the request page" hint={`${app.baseUrl}/p/${org.slug}`} />
      </Panel>

      <Panel title="Consent">
        <Tick name="withdrawalsHandled" defaultChecked={s.withdrawalsHandled} label="Our servers act when someone withdraws" hint="By calling /v1/check before use, or polling /v1/changes. See Consent, Install." />
        <Field label="Keep consent records for (years)" name="consentYears" type="number" min={1} max={30} defaultValue={s.consentYears} hint="You must be able to prove consent (Act s.6(10)). Seven years is the rule for registered Consent Managers and a sensible default for you." required />
        <Area label="Websites allowed to send choices" name="origins" rows={3} defaultValue={s.origins.join('\n')} placeholder="https://example.com" hint="One per line. Leave empty to allow any." />
      </Panel>

      <Panel title="Your product">
        <Select label="Do people under 18 use it?" name="children" defaultValue={s.children} options={[['unsure', 'Not sure'], ['yes', 'Yes'], ['no', 'No']]} hint="If yes, you need a parent’s verified consent and may not track or target ads at them (Act s.9)." />
        <Tick name="significant" defaultChecked={s.significant} label="The government has named us a Significant Data Fiduciary" hint="You would have been told. Most startups leave this off." />
        <Field label="Data Protection Board website" name="boardUrl" type="url" defaultValue={s.boardUrl} hint="Shown to people who want to complain. Check that it still works before you publish." required />
      </Panel>
      <Submit>Save settings</Submit>
    </ActionForm>
  );
}
