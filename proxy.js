// Adds a strict Content Security Policy with a fresh nonce to every page, and checks the
// login on the pages that need one.

import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { clerkHost, hasClerk } from './lib/clerk.js';

// Inline styles are blocked, apart from these three, which the Base UI library under our
// components writes into the page. Each hash allows one exact piece of text. If an
// update changes one, the browser console names the new hash. Without the last one, the
// plain checkbox shows beside the styled one.
const STYLES = [
  "'sha256-/TgjhdMCt5JpAhFxqj2C7mlsKvKukdIZeJSVaJ4o1oY='", // a closed Collapsible
  "'sha256-jfnFjtn+jSjy+nAst/rw/uqtsgKhs4oOkHm3s6V/eqE='", // a closed Accordion panel
  "'sha256-qEKUM5Nf3NMojcHSmLZ+c8ntxh6x/5XWh7iOAHlGAkI='", // the real checkbox behind a styled one
].join(' ');

// Clerk runs on these pages only. Its login card loads from Clerk and writes its own styles,
// so they get the wider rules below. Everything the public can open keeps the strict ones.
const CLERK_PAGES = /^\/(login|signup|welcome|dashboard)(\/|$)/;
const CLERK_STYLES = [
  "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='", // an empty tag, which its code box fills in later
  "'sha256-KQDhUccuEkZUQDnfbVDeY+ev2LZ+73AQR7ro4JppAY8='", // the blinking cursor in that box
].join(' ');
const PROTECT = 'https://*.protect.clerk.com';
const ROBOT_CHECK = 'https://challenges.cloudflare.com';

function secure(request, clerk) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development';
  const also = (sources) => (clerk ? ` ${sources}` : '');
  // Next.js needs eval and inline styles for its development tools only.
  const policy = [
    "default-src 'none'", `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ''}${also(`https://${clerkHost} ${ROBOT_CHECK} ${PROTECT}`)}`,
    ...(dev ? ["style-src 'self' 'unsafe-inline'"] : [`style-src 'self'${also(`'nonce-${nonce}' ${CLERK_STYLES}`)}`, `style-src-attr ${clerk ? "'unsafe-inline'" : `'unsafe-hashes' ${STYLES}`}`]),
    `img-src 'self' data:${also('https://img.clerk.com')}`, "font-src 'self'", `connect-src 'self'${dev ? ' ws:' : ''}${also(`https://${clerkHost} ${PROTECT}:*`)}`,
    `frame-src 'self'${also(`${ROBOT_CHECK} ${PROTECT}`)}`, ...(clerk ? ["worker-src 'self' blob:"] : []), "form-action 'self'", "base-uri 'none'", "frame-ancestors 'self'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('content-security-policy', policy);
  headers.set('x-nonce', nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  response.headers.set('x-frame-options', 'SAMEORIGIN');
  return response;
}

// On a public address, only logins made for that address count.
const { BASE_URL = '' } = process.env;
const withLogin = clerkMiddleware((_, request) => secure(request, true), BASE_URL.startsWith('https:') ? { authorizedParties: [new URL(BASE_URL).origin] } : {});

export async function proxy(request, event) {
  if (!hasClerk || !CLERK_PAGES.test(request.nextUrl.pathname)) return secure(request, false);
  const response = await withLogin(request, event);
  // Clerk sends the request on to the page's full address. This server listens on 127.0.0.1,
  // so Next.js takes "localhost" in that address for another site and calls itself.
  if (response.headers.has('x-middleware-rewrite')) {
    response.headers.delete('x-middleware-rewrite');
    response.headers.set('x-middleware-next', '1');
  }
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|sdk/|v1/|favicon.ico).*)'] };
