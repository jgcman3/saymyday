import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/{domain,contracts}/**/*.ts', 'apps/mobile/src/**/*.{ts,tsx}', 'supabase/functions/**/*.ts'],
      exclude: ['**/*_test.ts', '**/*.d.ts'],
      reporter: ['text-summary', 'json-summary', 'html'],
      thresholds: {
        'packages/domain/**/*.ts': { lines: 100, functions: 95, statements: 98, branches: 95 },
        'apps/mobile/src/lib/{study-library,read-pages}.ts': { lines: 100, branches: 80 },
      },
    },
  },
});
