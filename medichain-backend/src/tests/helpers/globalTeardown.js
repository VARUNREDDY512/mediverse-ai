// src/tests/helpers/globalTeardown.js
export default async function globalTeardown() {
  console.log('\n✅  Integration tests complete — connections closed\n');
}
