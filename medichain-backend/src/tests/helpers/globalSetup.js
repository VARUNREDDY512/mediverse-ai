// src/tests/helpers/globalSetup.js
// Runs once before all integration tests
export default async function globalSetup() {
  process.env.NODE_ENV    = 'test';
  process.env.JWT_SECRET  = 'test-secret-key-at-least-32-chars!!';
  process.env.PG_ENCRYPT_KEY = 'test-encrypt-key-exactly-32-chars!!';
  // DATABASE_URL and REDIS_*_URL must already be set in the test environment
  console.log('\n🧪  Integration test environment ready\n');
}
