import { PrismaClient } from '@prisma/client';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

async function main() {
  const db = new PrismaClient();
  let hasUsers: boolean;
  try {
    hasUsers = (await db.user.count()) > 0;
  } finally {
    await db.$disconnect();
  }
  if (hasUsers) {
    console.log('Existing workspace detected; skipping initial seed.');
    return;
  }
  const email = process.env.SEED_ADMIN_EMAIL?.trim() || '';
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      password.length < 12 || password.length > 256) {
    throw Error('A new database requires SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12–256 characters).');
  }
  const result = spawnSync(process.execPath, [join(__dirname, 'seed.js')], { stdio: 'inherit' });
  if (result.error || result.status !== 0) throw Error('Initial workspace seed failed.');
}
main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Initial workspace setup failed.');
  process.exitCode = 1;
});
