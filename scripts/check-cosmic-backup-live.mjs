// Read-only operational check: never print the password, session, response body,
// project URL or provider error. The fixed first-party origin prevents accidental
// disclosure of the owner password to a workflow input or redirect.
const origin = 'https://cosmicv2.v75ultimate.workers.dev';
const password = process.env.COSMIC_BACKUP_OWNER_PASSWORD;
const requested = process.env.COSMIC_BACKUP_PROBE;
const kinds = requested ? [requested] : ['mail','cloud'];
let verified = true;
if (!kinds.every(kind => ['mail','cloud','registry','mail-status','cloud-status','cloud-uploaded','cloud-verify'].includes(kind))) throw new Error('Invalid backup check');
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
      const status = kind === 'registry' || kind.endsWith('-uploaded') || kind.endsWith('-status');
      const target = kind === 'registry' ? 'cloud' : kind.replace(/-(uploaded|status|verify)$/,'');
      const operation = kind.endsWith('-verify') ? 'verify' : status ? 'status' : 'probe';
      const response = await fetch(origin + '/api/developer/' + target + '-backup-' + operation, {
        method: status ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
        headers: {Authorization:'Bearer '+token}
      });
      const body = await response.json().catch(() => ({}));
      if (kind === 'cloud-verify' && response.ok && body.ok) {
        console.log(`::notice::cloud current-namespace-has-records=${body.hasCurrentRecords === true}; scan-and-queue-drained=${body.scanAndQueueDrained === true}.`);
      }
      const lastSuccess = Number(body.lastSuccess) || 0, lastFailure = Number(body.lastFailure) || 0;
      // An old successful upload must not hide a newer failure. Empty Mail
      // sources may legitimately have neither timestamp.
      const healthy = !status || kind === 'registry' || !lastFailure || lastFailure <= lastSuccess;
      const ok = response.ok && body.ok && healthy && (!kind.endsWith('-status') || body.enabled) && (!kind.endsWith('-uploaded') || (body.enabled && lastSuccess > 0));
      if (status && response.ok && body.ok && kind !== 'registry') {
        const integer = n => Number.isSafeInteger(Number(n)) && Number(n) >= 0 ? Number(n) : 0;
        const phase = ['account','message','done'].includes(body.phase) ? body.phase : 'n/a';
        console.log(`::notice::${target} enabled=${body.enabled === true}; pending=${integer(body.pending)}; tables=${integer(body.tablesBackfilled)}/${integer(body.tableCount)}; phase=${phase}; last-success=${integer(body.lastSuccess)}; last-failure=${integer(body.lastFailure)}.`);
      }
      if (!ok) {
        verified = false;
        if (status) {
          const error = ['backup-control-unavailable','unauthorized','backup-status-unavailable'].includes(body.error) ? body.error : 'other';
          console.log(`::warning::${kind} status unavailable or no successful upload yet (HTTP ${response.status}; ${error}).`);
        }
      }
      console.log(`${kind}: ${ok ? (status ? 'status check passed' : 'credentials, RPC and read-only access responded') : 'check not verified (HTTP '+response.status+')'}`);
    }
    console.log('Empty-batch probes do not test write access, backup completeness, or recovery.');
  } catch {
    verified = false;
    console.log('Backup connection checks could not complete; no backup or recovery was verified.');
  }
}
if (requested && !verified) process.exitCode = 1;
