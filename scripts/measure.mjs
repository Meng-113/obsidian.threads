import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, hash, write } from './lib.mjs';

const candidates = [...new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root }).toString().split('\0').filter(Boolean))];
const maintained = candidates.filter(file => !file.startsWith('reports/') && fs.existsSync(path.join(root, file)) && fs.statSync(path.join(root, file)).isFile());
const auditFiles = candidates.filter(file => file.startsWith('reports/') && fs.existsSync(path.join(root, file)));
const baseline = JSON.parse(fs.readFileSync(path.join(root, 'reports/baseline.json')));
const deployment = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json')));
const sourceBytes = maintained.reduce((sum, file) => sum + fs.statSync(path.join(root, file)).size, 0);
const deployBytes = deployment.reduce((sum, file) => sum + file.bytes, 0);
const css = deployment.find(file => file.path === 'assets/css/theme.css');
const changed = Buffer.concat([fs.readFileSync(path.join(root, 'dist/site', css.path)), Buffer.from('\n/* Example CSS edit */\n')]);
const edited = deployment.map(file => file.path === css.path ? { ...file, bytes: changed.length, sha256: hash(changed) } : file);
const different = edited.filter((file, i) => file.sha256 !== deployment[i].sha256);
const report = {
  measurement: 'Raw file bytes; maintained source excludes generated audit reports, ignored dist, node_modules and IDE/Git files. Baseline had no audit reports. No wire-byte or production timing claims.',
  before: { sourceFiles: baseline.sourceFiles, sourceBytes: baseline.sourceBytes, deployableFiles: baseline.deployableFiles, deployableBytes: baseline.deployableBytes },
  after: { sourceFiles: maintained.length, sourceBytes, deployableFiles: deployment.length, deployableBytes: deployBytes },
  reductionPercent: { sourceBytes: Number((100 * (1 - sourceBytes / baseline.sourceBytes)).toFixed(2)), deploymentBytes: Number((100 * (1 - deployBytes / baseline.deployableBytes)).toFixed(2)) },
  checksumSimulation: { note: 'Content-manifest simulation, not an rsync benchmark. SSH/protocol overhead excluded.', unchanged: { files: 0, contentBytes: 0 }, singleCssEdit: { files: different.length, contentBytes: different.reduce((sum, file) => sum + file.bytes, 0), paths: different.map(file => file.path) }, oldScpFullUploadBytes: baseline.deployableBytes, optimizedScpFullUploadBytes: deployBytes },
  timing: { before: null, after: null, reason: 'No authenticated Vultr SSH identity is available locally. The workflow records real rsync statistics and elapsed transfer seconds on its next production run.' }
};
const otherAuditBytes = auditFiles.filter(file => file !== 'reports/metrics.json').reduce((sum, file) => sum + fs.statSync(path.join(root, file)).size, 0);
report.auditReports = { files: auditFiles.length, bytes: otherAuditBytes };
report.repositoryIncludingReports = { files: maintained.length + auditFiles.length, bytes: sourceBytes + otherAuditBytes };
for (let i = 0; i < 5; i++) {
  const ownBytes = Buffer.byteLength(JSON.stringify(report, null, 2) + '\n');
  report.auditReports.bytes = otherAuditBytes + ownBytes;
  report.repositoryIncludingReports.bytes = sourceBytes + report.auditReports.bytes;
}
write(path.join(root, 'reports/metrics.json'), report);
const old = new Set(execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean));
const added = candidates.filter(file => !old.has(file) && fs.existsSync(file) && !file.startsWith('reports/file-changes'));
const removed = [...old].filter(file => !fs.existsSync(file));
const modified = execFileSync('git', ['diff', '--name-only', '--diff-filter=M', '-z']).toString().split('\0').filter(Boolean);
write(path.join(root, 'reports/file-changes.json'), { added: [...added, 'reports/file-changes.json'].sort(), removed: removed.sort(), modified: modified.sort(), note: 'Working tree against the original Git HEAD, including the previously requested white-theme restoration. No commits, branch changes or deployment were performed.' });
console.log(report);
