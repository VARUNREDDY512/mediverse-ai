// jest.config.js
export default {
  testEnvironment:   'node',
  transform:         {},                  // native ESM — no transform needed
  extensionsToTreatAsEsm: ['.js'],
  moduleNameMapper:  {
    '^(\\.{1,2}/.*)\\.js$': '$1',         // resolve .js imports in ESM
  },
  testMatch: [
    '**/tests/unit/**/*.test.js',
    '**/tests/integration/**/*.test.js',
  ],
  testPathIgnorePatterns: ['/node_modules/'],
  // Unit tests run first, integration tests require DB
  projects: [
    {
      displayName: 'unit',
      testMatch:   ['**/tests/unit/**/*.test.js'],
      testEnvironment: 'node',
    },
    {
      displayName: 'integration',
      testMatch:   ['**/tests/integration/**/*.test.js'],
      testEnvironment: 'node',
      globalSetup:     '<rootDir>/src/tests/helpers/globalSetup.js',
      globalTeardown:  '<rootDir>/src/tests/helpers/globalTeardown.js',
    },
  ],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/tests/**',
    '!src/db/migrations/**',
  ],
  coverageThresholds: {
    global: { branches: 70, functions: 75, lines: 75, statements: 75 },
  },
};
