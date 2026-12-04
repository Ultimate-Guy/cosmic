// Read-only operational check: never print the password, session, response body,
// project URL or provider error. The fixed first-party origin prevents accidental
// disclosure of the owner password to a workflow input or redirect.
const origin = 'https://cosmicv2.v75ultimate.workers.dev';
const password = process.env.COSMIC_BACKUP_OWNER_PASSWORD;
if (!password) {
  console.log('Backup connection checks skipped: owner secret not configured.');
} else {
  try {
    const login = await fetch(origin + '/api/admin/session', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({username:'TheDevilAngel',password})
    });
    if (!login.ok) throw new Error('owner session unavailable');
    const {token} = await login.json();
    if (typeof token !== 'string' || !token) throw new Error('owner session unavailable');
    for (const kind of ['mail','cloud']) {
      const response = await fetch(origin + '/api/developer/' + kind + '-backup-probe', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
        headers: {Authorization:'Bearer '+token}
      });
      const body = await response.json().catch(() => ({}));
      console.log(`${kind}: ${response.ok && body.ok ? 'credentials, RPC and read-only access responded' : 'connection or migration not verified (HTTP '+response.status+')'}`);
    }
    console.log('Empty-batch probes do not test write access, backup completeness, or recovery.');
  } catch {
    console.log('Backup connection checks could not complete; no backup or recovery was verified.');
  }
}
