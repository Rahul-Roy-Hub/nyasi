import Link from 'next/link';
import { CodeIcon } from 'lucide-react';
import { Code, Reveal } from '@/components/client';
import { Empty, Panel } from '@/components/kit';
import { choicesLink, currentNotice } from '@/lib/consent.js';
import { settingsOf } from '@/lib/db.js';
import { requireUser } from '@/lib/session.js';

export const metadata = { title: 'Install' };

export default async function InstallPage() {
  const { app, db, org } = await requireUser();
  const notice = await currentNotice(db, org.id);
  if (!notice) return <Empty icon={CodeIcon}>Publish your notice first. Then this page shows the code to add to your site and app.</Empty>;
  const { baseUrl } = app;
  const choices = choicesLink(settingsOf(org));
  const purpose = notice.content.purposes.find((p) => p.basis === 'consent')?.key || 'analytics';
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23.5rem]">
      <div className="grid min-w-0 gap-4 *:gap-3">
        <Panel title="1. Add the notice to your website" lead="Put this in the head of every page.">
          <Code text={`<script type="module" src="${baseUrl}/sdk/nyasi.js"\n  data-nyasi-key="${org.public_key}"></script>`} />
          <p>To let people change their mind from an email or another page, link to {choices ? <code>{choices}</code> : <>your site’s address with <code>#nyasi-choices</code> at the end</>}.</p>
        </Panel>
        <Panel title="2. Hold back your trackers" lead="Change each analytics or ad tag like this. It loads only after the person agrees to that purpose.">
          <Code text={`<script type="text/plain" data-nyasi-purpose="${purpose}"\n  src="https://example.com/tracker.js"></script>`} />
        </Panel>
        <Panel title="3. Connect choices to your users" lead={<>When someone signs in, make a signature on your server and pass it to the page. This stops anyone from answering for another person. The identity secret is in <Link className="link" href="/dashboard/settings/keys">Settings, Keys</Link>.</>}>
          <Code text={`// On your server (Node)\nimport { createHmac } from 'node:crypto';\nconst sig = createHmac('sha256', process.env.NYASI_IDENTITY_SECRET)\n  .update(user.id).digest('hex');\n\n// On the page\nawait Nyasi.identify(user.id, sig);`} />
        </Panel>
        <Panel title="4. Check before you use the data" lead="Ask before each send or sync. This needs a secret key, so call it from your server only.">
          <Code text={`const res = await fetch('${baseUrl}/v1/check', {\n  method: 'POST',\n  headers: { authorization: \`Bearer \${process.env.NYASI_SECRET_KEY}\`,\n    'content-type': 'application/json' },\n  body: JSON.stringify({ user: user.id, purpose: '${purpose}' }),\n});\nconst { allowed } = await res.json();`} />
          <p>To pass withdrawals on to your vendors, poll <code>GET /v1/changes?after=</code> with the last number you saw.</p>
        </Panel>
        <Panel title="Mobile apps" lead="Open this address in a WebView. Choices go into the same log.">
          <Code text={`${baseUrl}/c/${org.public_key}`} />
          <Reveal label="React Native example">
            <Code text={`const url = '${baseUrl}/c/${org.public_key}#' + new URLSearchParams({\n  person: user.id, sig, lang: 'hi',\n});\n\n<WebView source={{ uri: url }} onMessage={(e) => {\n  const m = JSON.parse(e.nativeEvent.data);\n  if (m.type === 'nyasi:change') applyChoices(m.decisions);\n}} />`} />
            <p>To draw your own screen instead, import <code>createClient</code> from <code>public/sdk/client.js</code>. It has no dependencies.</p>
          </Reveal>
          <Reveal label="Flutter, Android and iOS"><p>Add a message handler named <code>NyasiBridge</code> (Flutter and Android) or <code>nyasi</code> (iOS). It receives the same JSON text as the example above. On Android, name the method <code>postMessage</code>.</p></Reveal>
        </Panel>
      </div>
      <Panel className="xl:sticky xl:top-4" title="Preview" lead="This is the live page. Anything you save here goes into the log as a visitor.">
        <iframe src={`/c/${org.public_key}`} title="Consent notice preview" className="h-[38rem] w-full rounded-lg border bg-white dark:bg-black" />
      </Panel>
    </div>
  );
}
