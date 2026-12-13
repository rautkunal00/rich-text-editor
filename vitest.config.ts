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
        // Use forks pool with single thread, isolate false to reuse worker
        // This avoids undici worker thread issues in CI (Node 22+)
        pool: 'forks',
        singleThread: true,
        isolate: false,
        // Disable parallel execution to prevent worker spawn issues
        maxConcurrency: 1,
    },
});
