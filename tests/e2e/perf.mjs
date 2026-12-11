// Runs the performance check (tests/e2e/perf.spec.ts) with one worker. Cross-platform launcher for
// `npm run test:e2e:perf` (sets E2E_PERF, which the spec requires). Extra arguments go to Playwright.
import { spawnSync } from 'node:child_process';

const args = ['playwright', 'test', 'tests/e2e/perf.spec.ts', '--workers=1', ...process.argv.slice(2)];
const result = spawnSync('npx', args, { stdio: 'inherit', shell: true, env: { ...process.env, E2E_PERF: '1' } });
process.exit(result.status ?? 1);
