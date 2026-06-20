#!/usr/bin/env node
// path-check.js
// Run this INSIDE the container to verify all paths resolve correctly:
//   docker-compose exec api node path-check.js
//
// Or before starting:
//   docker-compose run --rm api node path-check.js

import { existsSync, readdirSync } from 'fs';
import { fileURLToPath }           from 'url';
import { dirname, resolve }        from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

console.log('\n═══════════════════════════════════════');
console.log('  MediChain Path Resolution Checker');
console.log('═══════════════════════════════════════\n');

console.log('process.cwd()   :', process.cwd());
console.log('__dirname       :', __dirname);
console.log('Node version    :', process.version);
console.log('');

// All critical paths that must exist
const REQUIRED_PATHS = [
  // Server entry points
  'src/server.js',
  'src/app.js',

  // Agents
  'src/agents/aiRoutes.js',

  // Middleware — these are what was missing
  'src/middleware/authenticate.js',
  'src/middleware/authorize.js',
  'src/middleware/checkRecordAccess.js',

  // Utils
  'src/utils/apiResponse.js',
  'src/utils/logger.js',

  // Config
  'src/config/env.js',

  // Database
  'src/db/pool.js',

  // Storage
  'src/storage/presignedUrl.js',

  // Domains
  'src/domains/auth/auth.router.js',
  'src/domains/appointments/appointments.router.js',
  'src/domains/doctors/doctors.router.js',
  'src/domains/records/records.router.js',
  'src/domains/access/access.router.js',
  'src/domains/notifications/notifications.router.js',
];

let allGood = true;

REQUIRED_PATHS.forEach((relativePath) => {
  const absolutePath = resolve(process.cwd(), relativePath);
  const exists = existsSync(absolutePath);
  const icon   = exists ? '✅' : '❌';
  console.log(`${icon} ${relativePath}`);
  if (!exists) allGood = false;
});

console.log('\n');

if (!allGood) {
  console.log('❌ SOME PATHS ARE MISSING');
  console.log('\nContents of /app:');
  try { readdirSync('/app').forEach((f) => console.log('  /app/' + f)); } catch {}
  console.log('\nContents of /app/src (if exists):');
  try { readdirSync('/app/src').forEach((f) => console.log('  /app/src/' + f)); } catch {}
  console.log('\nFix: Check your Dockerfile COPY strategy.');
  console.log('Correct: COPY src ./src   → creates /app/src/');
  console.log('Wrong:   COPY . .         → copies src/* into /app/ directly\n');
  process.exit(1);
} else {
  console.log('✅ All paths resolve correctly — safe to start server\n');
  process.exit(0);
}