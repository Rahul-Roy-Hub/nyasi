'use client';

import { Bare } from '@/components/bare';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }) {
  return (
    <Bare title="Something went wrong on our side" lead="Nothing you saved before this was lost. Try again, and check the server log if it keeps happening.">
      <Button size="lg" className="justify-self-start" onClick={reset}>Try again</Button>
    </Bare>
  );
}
