// Read-only staging probe. Never log connection strings, hostnames, or driver
// errors: database exceptions may contain credentials or provider details.
import { neon } from '@neondatabase/serverless';
import { pathToFileURL } from 'node:url';

export async function checkConnection(connectionString, factory = neon) {
  try {
    if (typeof connectionString !== 'string' || !connectionString) throw new Error('missing');
    const url = new URL(connectionString);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
        !url.hostname.endsWith('.neon.tech') || !url.username || !url.password ||
        !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode'))) {
      throw new Error('invalid');
    }
    const sql = factory(connectionString, {fetchOptions: {signal: AbortSignal.timeout(15000)}});
    const result = await sql`SELECT 1 AS ok`;
    if (!Array.isArray(result) || result.length !== 1 || Number(result[0]?.ok) !== 1) throw new Error('unexpected');
  } catch {
    throw new Error('Neon staging check failed. Verify the secret, network and database availability.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkConnection(process.env.NEON_DATABASE_URL);
    console.log('Neon staging read-only SELECT 1 succeeded. No application data was read or written.');
  } catch {
    console.error('Neon staging check failed. Verify the secret, network and database availability.');
    process.exitCode = 1;
  }
}
