/** Unit tests for the console: services, interceptors, guards and translations. */
const { createCjsPreset } = require('jest-preset-angular/presets');
module.exports = {
  ...createCjsPreset(),
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  collectCoverageFrom: ['src/app/core/**/*.ts', '!src/app/core/models/**'],
  coverageDirectory: 'coverage',
};
