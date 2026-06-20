// ─────────────────────────────────────────────────────────────
// src/tests/helpers/tokenFactory.js
// Generates real JWTs for use in integration tests
// ─────────────────────────────────────────────────────────────
import jwt        from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';

const SECRET = process.env.JWT_SECRET ?? 'test-secret-key-at-least-32-chars!!';

export function makeToken(overrides = {}) {
  const payload = {
    sub:  uuid(),
    role: 'patient',
    jti:  uuid(),
    ...overrides,
  };
  return {
    token:   jwt.sign(payload, SECRET, { expiresIn: '15m' }),
    payload,
  };
}

export function makePatientToken(id)  { return makeToken({ sub: id ?? uuid(), role: 'patient' }); }
export function makeDoctorToken(id)   { return makeToken({ sub: id ?? uuid(), role: 'doctor'  }); }
export function makeAdminToken(id)    { return makeToken({ sub: id ?? uuid(), role: 'admin'   }); }

export function makeExpiredToken() {
  return jwt.sign({ sub: uuid(), role: 'patient', jti: uuid() }, SECRET, { expiresIn: '-1s' });
}
