// Print only the connection URL for capture by the entrypoint (not to the logs).
const { DB_HOST = 'db', DB_PASSWORD, JWT_SECRET, APP_ORIGIN } = process.env;
function fail(message) {
  console.error(message);
  process.exit(1);
}
if (!DB_PASSWORD || DB_PASSWORD.length < 16) fail('DB_PASSWORD must contain at least 16 characters.');
if (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('CHANGE')) fail('Set a random JWT_SECRET of at least 32 characters.');
try {
  const origin = new URL(APP_ORIGIN || '');
  if (origin.protocol !== 'https:' || origin.origin !== APP_ORIGIN) throw new Error();
} catch {
  fail('APP_ORIGIN must be the exact HTTPS origin, e.g. https://fieldspan.example.com (no trailing slash).');
}
if (!/^[a-zA-Z0-9.-]+$/.test(DB_HOST)) fail('Invalid DB_HOST.');
process.stdout.write('postgresql://fieldspan:' + encodeURIComponent(DB_PASSWORD) + '@' + DB_HOST + ':5432/fieldspan?schema=public');
