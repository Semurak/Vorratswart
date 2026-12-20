import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    // Integrationstests teilen sich eine Datenbank und laufen deshalb nacheinander.
    fileParallelism: false,
  },
});
