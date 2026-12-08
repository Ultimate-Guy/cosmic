// Node entry point for the manual staging probe. Never print secrets.
import { pathToFileURL } from 'node:url';
import { checkConnection } from './neon-connection.mjs';
export { checkConnection } from './neon-connection.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkConnection(process.env.NEON_DATABASE_URL);
    console.log('Neon staging read-only SELECT 1 succeeded. No application data was read or written.');
  } catch {
    console.error('Neon staging check failed. Verify the secret, network and database availability.');
    process.exitCode = 1;
  }
}
