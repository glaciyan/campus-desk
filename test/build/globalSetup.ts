/**
 * Builds the app and bundles the Worker the way CI deploys them, into a
 * temporary directory (dist/ is left alone), once for all build checks.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    buildDir: string;
  }
}

export default function setup(project: TestProject) {
  const root = mkdtempSync(join(tmpdir(), 'campus-desk-build-'));
  const dist = join(root, 'dist');
  const run = (args: string[]) =>
    execFileSync('pnpm', ['exec', ...args], {
      cwd: project.config.root,
      stdio: 'pipe',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
  try {
    run(['vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error']);
    run(['wrangler', 'deploy', '--dry-run', '--env=', '--outdir', join(root, 'worker'), '--assets', dist]);
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(`build failed:\n${stdout?.toString() ?? ''}\n${stderr?.toString() ?? ''}`);
  }
  project.provide('buildDir', root);
  return () => rmSync(root, { recursive: true, force: true });
}
