export default {
  testEnvironment: "node",
  testMatch: [
    '**/*.test.js',
    '**/__tests__/**/*.js',
    '**/?(*.)+(spec|test).js'
  ],
  collectCoverageFrom: [
    "src/**/*.js",
    "!src/server.js",
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "lcov", "html"],
  // Il cricchetto: la copertura globale non può scendere sotto i valori misurati il 2026-12-03 (con i test PostgreSQL
  // attivi: 90,5% istruzioni, 83,3% rami, 92,8% funzioni, 90,2% righe). Il 100% si chiede su ciò che si modifica
  // (.claude/skills/verifica-prima-della-pr). Si alza quando la copertura sale: mai si abbassa.
  coverageThreshold: { global: { statements: 90, branches: 83, functions: 92, lines: 90 } },
  moduleFileExtensions: ["js", "json"],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1'
  },
  transform: {},
  verbose: true,
};
