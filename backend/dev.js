const { spawn } = require('node:child_process');
const path = require('node:path');

const frontend = path.resolve(__dirname, '../frontend');
const jobs = [
  { cwd: __dirname, args: ['--watch', 'server.js'] },
  { cwd: frontend, args: ['node_modules/vite/bin/vite.js'] },
].map(({ cwd, args }) => spawn(process.execPath, args, { cwd, stdio: 'inherit' }));

function stop(code) {
  for (const job of jobs) if (!job.killed) job.kill();
  process.exitCode = code;
}

for (const job of jobs) {
  job.on('error', (error) => { console.error(error.message); stop(1); });
  job.on('exit', (code) => stop(code ?? process.exitCode ?? 0));
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
