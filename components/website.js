// The result of a website check, shown in the dashboard and on the public site.

import { Reveal } from '@/components/client';
import { LinkButton, Mark, Row, Rows, Section } from '@/components/kit';
import { plural } from '@/lib/util.js';
import { LOOKS, verdict } from '@/lib/website.js';

export const short = (url) => url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');
export const Page = ({ url }) => <a className="link" href={url} target="_blank" rel="noreferrer">{short(url)}</a>;
const Pages = ({ list }) => list.length > 0 && <p>{list.map((url, i) => <span key={url}>{i > 0 && ', '}<Page url={url} /></span>)}</p>;
const PARTS = [
  ['gap', 'To fix', 'gap', 'To fix'],
  ['partial', 'Look closer', 'partial', 'Look closer'],
  ['unsure', 'Could not check', 'na', 'Could not check'],
  ['met', 'Looks fine', 'met', 'Fine'],
];

export function Score({ r, children }) {
  return (
    <div className="grid gap-0.5">
      <p className="font-heading text-3xl leading-none font-semibold tracking-tight">{verdict(r.results)}</p>
      <p className="text-muted-foreground">Nyasi read {plural(r.pages.length, 'page')}.{r.thin && ' This site is put together in the visitor’s browser, so much of it is not visible from outside.'}</p>
      {children}
      <Reveal label="Which pages?"><Pages list={r.pages} />{r.unread.length > 0 && <><p className="mb-0!">Found, but could not be read:</p><Pages list={r.unread} /></>}</Reveal>
    </div>
  );
}

/** `guide` adds the way to the dashboard page where each point is put right. */
export function Findings({ r, guide = false }) {
  const by = Map.groupBy(r.results, (x) => x.status);
  return PARTS.filter(([id]) => by.has(id)).map(([id, title, mark, word]) => (
    <Section key={id} title={title} className="mt-8">
      <Rows>
        {by.get(id).map((x) => {
          const look = LOOKS.find((l) => l.id === x.id);
          const open = ['gap', 'partial'].includes(id);
          return (
            <Row key={x.id} cite={look.cite} title={look.title} end={<Mark status={mark}>{word}</Mark>}>
              <p>{x.note}</p>
              <Pages list={x.where} />
              {open && <p className="text-foreground">{x.fix || look.fix}{guide && !x.fix && look.tip && ` ${look.tip}`}</p>}
              {open && guide && look.href && <LinkButton size="sm" className="mt-1 justify-self-start" href={look.href}>{look.go}</LinkButton>}
            </Row>
          );
        })}
      </Rows>
    </Section>
  ));
}
