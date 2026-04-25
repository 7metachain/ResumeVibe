/**
 * Cookie refresh middleware for Supabase Auth.
 * Wires up in `middleware.ts` at the project root.
 */
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { publicEnv } from '@/lib/env';

/**
 * Clone live request headers (including Cookie after `request.cookies.set`)
 * and forward pathname for RSC layouts. Must NOT reuse a Headers snapshot from
 * before a session refresh — that stale Cookie header caused refresh loops and
 * endless Turbopack Fast Refresh in dev.
 */
function nextWithForwardedRequest(request: NextRequest) {
  const headers = new Headers(request.headers);
  // `pathname` can be "" on some edge URLs; empty would make layouts treat path as "/" and 307-loop.
  const path = request.nextUrl.pathname || '/';
  headers.set('x-current-path', path);
  return NextResponse.next({ request: { headers } });
}

export async function updateSession(request: NextRequest) {
  let response = nextWithForwardedRequest(request);

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, applyResponseHeaders) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = nextWithForwardedRequest(request);
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          if (applyResponseHeaders) {
            Object.entries(applyResponseHeaders).forEach(([key, value]) =>
              response.headers.set(key, value),
            );
          }
        },
      },
    },
  );

  // Refresh the session if expired — required for Server Components
  await supabase.auth.getUser();

  return response;
}
