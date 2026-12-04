#!/usr/bin/env node
// Live-Worker Entry session helper for CI browser/HTTP validators.
//
// The production Worker only releases authenticated raw content (real HTML,
// scripts, catalogs, game documents, deployment.json) to requests carrying
// the signed Entry session cookie. Every CI check that inspects the live UI
// must first exchange the workflow's entry code for that cookie and attach it
// to its Playwright contexts and plain fetch() calls.

const SESSION_COOKIE_NAME = 'study_session';

export async function acquireLiveSessionCookie(origin, code) {
  if (!code) {
    throw new Error('COSMIC_ENTRY_ACCESS_CODE is not set; live validation requires the Entry access code');
  }
  const ownerPassword = process.env.COSMIC_ENTRY_OWNER_PASSWORD;
  if (!ownerPassword) throw new Error('COSMIC_ENTRY_OWNER_PASSWORD is not set; live validation requires the owner approval password');
  const base = String(origin || 'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/, '');
  const response = await fetch(base + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, admin_password: ownerPassword })
  });
  if (!response.ok) {
    throw new Error('Entry session acquisition failed with HTTP ' + response.status);
  }
  const raw = String(response.headers.get('set-cookie') || '');
  const match = raw.match(new RegExp(SESSION_COOKIE_NAME + '=([^;]*)'));
  if (!match) throw new Error('Entry session cookie was not returned by the Worker');
  return { name: SESSION_COOKIE_NAME, value: decodeURIComponent(match[1]), url: base + '/' };
}

export async function attachLiveSession(context, origin, code) {
  const cookie = await acquireLiveSessionCookie(origin, code);
  await context.addCookies([cookie]);
}

export function liveSessionCookieHeader(cookie) {
  return cookie.name + '=' + cookie.value;
}
