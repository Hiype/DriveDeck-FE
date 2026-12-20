import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const nextBin = path.resolve(__dirname, '..', 'node_modules', 'next', 'dist', 'bin', 'next');

const rawArgs = process.argv.slice(2);
let hostname = '0.0.0.0';
let port = '3000';
const passthrough = [];

for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i];
  if (arg === '--host' || arg === '--hostname' || arg === '-H') {
    if (rawArgs[i + 1]) hostname = rawArgs[++i];
  } else if (arg.startsWith('--host=')) {
    hostname = arg.slice('--host='.length);
  } else if (arg.startsWith('--hostname=')) {
    hostname = arg.slice('--hostname='.length);
  } else if (arg === '--port' || arg === '-p') {
    if (rawArgs[i + 1]) port = rawArgs[++i];
  } else if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length);
  } else {
    passthrough.push(arg);
  }
}

const child = spawn(
  process.execPath,
  [nextBin, 'dev', '-H', hostname, '-p', port, ...passthrough],
  { stdio: 'inherit', env: process.env }
);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
