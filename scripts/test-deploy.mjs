import path from 'node:path';
import { spawnSync } from 'node:child_process';
const bash = process.platform === 'win32' ? path.join(process.env.ProgramFiles || 'C:/Program Files', 'Git/bin/bash.exe') : 'bash';
const result = spawnSync(bash, ['scripts/test-deploy.sh'], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status;
