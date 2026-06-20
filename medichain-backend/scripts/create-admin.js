#!/usr/bin/env node
import 'dotenv/config';
import bcrypt from 'bcrypt';

import { query, primary, replica } from '../src/db/pool.js';
import { encryptPII, hashForLookup } from '../src/utils/crypto.js';

const BCRYPT_ROUNDS = 12;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const val = argv[i + 1];
    if (!val || val.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = val;
      i += 1;
    }
  }
  return args;
}

function usage() {
  console.log(
    'Usage: npm run create:admin -- --email <email> --password <password> --fullName <name> [--phone <phone>]'
  );
}

async function main() {
  const args = parseArgs(process.argv);
  const email = String(args.email ?? '').trim().toLowerCase();
  const password = String(args.password ?? '');
  const fullName = String(args.fullName ?? '').trim();
  const phone = args.phone ? String(args.phone).trim() : null;

  if (!email || !password || !fullName) {
    usage();
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('Password must be at least 10 characters.');
    process.exit(1);
  }

  const emailHash = hashForLookup(email);
  const { rows: existing } = await query(
    'SELECT id, role FROM users WHERE email_hash = $1',
    [emailHash]
  );
  if (existing.length) {
    console.error(`User already exists with this email. id=${existing[0].id} role=${existing[0].role}`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const { rows } = await query(
    `INSERT INTO users
      (role, email, email_hash, full_name, phone, password_hash, is_active, email_verified)
     VALUES
      ('admin', $1, $2, $3, $4, $5, TRUE, TRUE)
     RETURNING id, role, created_at`,
    [
      encryptPII(email),
      emailHash,
      encryptPII(fullName),
      phone ? encryptPII(phone) : null,
      passwordHash,
    ],
    { write: true }
  );

  const user = rows[0];
  console.log(`Admin created successfully: id=${user.id} role=${user.role} created_at=${user.created_at.toISOString()}`);
}

main()
  .catch((err) => {
    console.error('Failed to create admin:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([primary.end(), replica.end()]);
  });
