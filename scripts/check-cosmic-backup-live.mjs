// Read-only operational check: never print the password, session, response body,
// project URL or provider error. The fixed first-party origin prevents accidental
// disclosure of the owner password to a workflow input or redirect.
const origin = 'https://cosmicv2.v75ultimate.workers.dev';
const password = process.env.COSMIC_BACKUP_OWNER_PASSWORD;
const requested = process.env.COSMIC_BACKUP_PROBE;
const kinds = requested ? [requested] : ['mail','cloud'];
let verified = true;
if (!kinds.every(kind => kind === 'mail' || kind === 'cloud' || kind === 'registry')) throw new Error('Invalid backup check');
if (!password) {
  console.log('Backup connection checks skipped: owner secret not configured.');
  verified = false;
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
    for (const kind of kinds) {
      const response = await fetch(origin + (kind === 'registry' ? '/api/developer/cloud-backup-status' : '/api/developer/' + kind + '-backup-probe'), {
        method: kind === 'registry' ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
        headers: {Authorization:'Bearer '+token}
      });
      const body = await response.json().catch(() => ({}));
      const ok = response.ok && body.ok;
      if (!ok) {
        verified = false;
        if (kind === 'registry') {
          const error = ['backup-control-unavailable','unauthorized','backup-status-unavailable'].includes(body.error) ? body.error : 'other';
          console.log(`::warning::Registry status unavailable (HTTP ${response.status}; ${error}).`);
        }
      }
      console.log(`${kind}: ${ok ? (kind === 'registry' ? 'registry status responded' : 'credentials, RPC and read-only access responded') : 'connection not verified (HTTP '+response.status+')'}`);
    }
    console.log('Empty-batch probes do not test write access, backup completeness, or recovery.');
  } catch {
    verified = false;
    console.log('Backup connection checks could not complete; no backup or recovery was verified.');
  }
}
if (requested && !verified) process.exitCode = 1;
