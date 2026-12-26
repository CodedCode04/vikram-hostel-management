// Runs Python inside ai-service/.venv on any OS.  node scripts/ai.mjs setup | dev | test
import { spawnSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../ai-service/', import.meta.url));
const win = process.platform === 'win32';
const python = `${cwd}.venv/${win ? 'Scripts/python.exe' : 'bin/python'}`;
const run = (cmd, args) => {
  const { status, error } = spawnSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, MODEL_CACHE_DIR: '.models' } });
  if (error) console.error(error.message);
  if (status) process.exit(status);
};

const task = process.argv[2];
if (task === 'setup') {
  if (!existsSync(python)) run(win ? 'python' : 'python3', ['-m', 'venv', '.venv']);
  run(python, ['-m', 'pip', 'install', '-q', '-r', 'requirements-dev.txt']);
} else if (!existsSync(python)) {
  console.error('The AI service is not installed yet. Run: npm run setup');
  process.exit(task === 'dev' ? 0 : 1); // the rest of the app still works without it
} else if (task === 'test') {
  run(python, ['-m', 'pytest', '-q']);
} else {
  const child = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', '8000', '--log-level', 'warning'], {
    cwd, stdio: 'inherit', env: { ...process.env, MODEL_CACHE_DIR: '.models' },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill());
}
