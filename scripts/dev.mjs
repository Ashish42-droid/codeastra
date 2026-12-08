import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const isWin = process.platform === 'win32';
const pnpmCmd = isWin ? 'pnpm.cmd' : 'pnpm';

console.info('[workspace] Building backend before starting dev servers...');
const buildResult = spawnSync(pnpmCmd, ['--filter', 'briefready-backend', 'build'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: isWin,
});

if (buildResult.status !== 0) {
  process.exit(buildResult.status ?? 1);
}

const envFileArg = fs.existsSync(path.join(rootDir, '.env.local')) ? ['--env-file=.env.local'] : [];

const backendPort = process.env.PORT ?? '4000';
const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';

const backendProc = spawn(process.execPath, [...envFileArg, '--watch', 'backend/dist/server.js'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: backendPort,
    FRONTEND_URL: frontendUrl,
  },
});

const frontendProc = spawn(pnpmCmd, ['--filter', 'briefready-frontend', 'dev'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: isWin,
  env: {
    ...process.env,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? `http://localhost:${backendPort}`,
    BACKEND_URL: process.env.BACKEND_URL ?? `http://127.0.0.1:${backendPort}`,
  },
});

const shutdown = (code = 0) => {
  backendProc.kill();
  frontendProc.kill();
  process.exit(code);
};

backendProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
frontendProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
