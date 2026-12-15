import { notFound } from 'next/navigation';
import { Bare } from '@/components/bare';
import { Facts } from '@/components/kit';
import { getApp } from '@/lib/app.js';
import { CONFIRM_DAYS, typeOf } from '@/lib/requests.js';
import { day, sha256 } from '@/lib/util.js';

export const metadata = { title: { absolute: 'Your request' } };

export default async function StatusPage({ params }) {
  const { slug, token } = await params;
  const { db } = getApp();
  const org = await db.get('select * from nyasi.orgs where slug = ?', slug);
  const r = org && await db.get('select * from nyasi.requests where org_id = ? and track_hash = ?', org.id, sha256(token));
  if (!r) notFound();
  const [title, lead] = {
    unverified: ['One more step: check your email', `We will email you a link. Open it within ${CONFIRM_DAYS} days to confirm this request is yours. Nothing happens until you do. Look in your spam folder too.`],
    open: ['We are working on it', `You confirmed this request. We will reply by email before ${day(r.due_at)}.`],
    done: ['Your request is complete', `We sent our reply by email on ${day(r.closed_at)}.`],
    declined: ['We have answered your request', `We sent our reply by email on ${day(r.closed_at)}. It explains why we could not do what you asked.`],
  }[r.status];
  return (
    <Bare top={org.name} title={title} lead={lead}>
      <div className="rounded-lg bg-muted px-4 py-3.5"><Facts items={[['Reference', <b key="ref" className="font-semibold">{r.ref}</b>], ['Request', typeOf(r.type).label], ['Received', day(r.created_at)], ['Reply by', day(r.due_at)]]} /></div>
      <p className="text-muted-foreground">Save this page’s address to check back later.</p>
    </Bare>
  );
}
