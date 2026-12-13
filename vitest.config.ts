import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['tests/**/*.test.ts'],
        // Headroom for the sanitizer's 2 MB performance test and the large paste tests on slower machines.
        testTimeout: 20_000,
        // Test files run one after another: each holds a full jsdom + editor, and the timing-based sanitizer performance tests
        // (2 MB nested content, 10 s limit) fail when many heavy files share a smaller machine.
        fileParallelism: false,
        // Use threads pool instead of forks to avoid undici compatibility issues in CI
        pool: 'threads',
        poolOptions: {
            threads: {
                singleThread: true,
            },
        },
    },
});
