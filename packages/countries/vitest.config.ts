import { defineConfig } from 'vitest/config';
import '../../vitest.tmpdir.ts'; // puts Vitest's temp folder on disk when /tmp is RAM (see the file)

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Removes the temp folder Vitest leaves behind after each run (see the file).
    globalSetup: ['../../vitest.tmpdir.ts'],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts'],
      thresholds: { lines: 95, functions: 95, branches: 85, statements: 95 },
    },
  },
});
