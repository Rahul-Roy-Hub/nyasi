import { cn } from 'cn';
import { Logo, SOURCE } from '@/components/kit';
import { Card, CardContent } from '@/components/ui/card';

/** A page without the dashboard menu. `brand` shows the kit's own mark; public pages show the company's name instead. */
export const Bare = ({ top, brand = false, wide, title, lead, action, children }) => (
  <div className="min-h-svh bg-sidebar px-3 py-8 sm:px-6 sm:py-14 print:min-h-0 print:bg-transparent print:p-0">
    <div className={cn('mx-auto grid gap-5', wide ? 'max-w-4xl' : 'max-w-lg')}>
      {top && <p className="flex items-center gap-2.5 px-1 font-heading text-base font-semibold [overflow-wrap:anywhere]">{brand && <Logo />}{top}</p>}
      <main>
        <Card className={cn('shadow-sm [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(7)] print:ring-0 print:shadow-none print:[--card-spacing:0px]', wide && 'sm:[--card-spacing:--spacing(9)]')}>
          <CardContent className="grid gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="grid gap-1.5"><h1 className="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>{lead && <div className="max-w-prose text-muted-foreground">{lead}</div>}</div>
              {action}
            </div>
            {children}
          </CardContent>
        </Card>
      </main>
      <footer className="px-1 text-xs text-muted-foreground print:hidden">Made with Nyasi, which is free and open source. <a className="link" href={SOURCE} target="_blank" rel="noreferrer">Source code</a></footer>
    </div>
  </div>
);
