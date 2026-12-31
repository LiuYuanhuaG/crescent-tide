import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const archive = 'outputs/crescent-tide-pages.zip';
const remote = 'origin';
const branch = 'pages';
const tracking = `refs/remotes/${remote}/${branch}`;
const [command, ...args] = process.argv.slice(2);
const preview = args[0] === '--dry-run' || process.env.npm_config_dry_run === 'true';

function git(args, options = {}) {
  return execFileSync('git', ['-c', 'http.version=HTTP/1.1', ...args], {
    cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...options,
  }).trim();
}

// A private index snapshots the live game without staging, stashing or switching branches.
function snapshot(parent) {
  const temp = mkdtempSync(join(tmpdir(), 'crescent-pages-'));
  const index = join(temp, 'index');
  const stage = (...args) => git(['-c', 'core.autocrlf=input', '-c', 'core.safecrlf=false', ...args], {
    env: { ...process.env, GIT_INDEX_FILE: index },
  });
  try {
    stage('read-tree', '--empty');
    stage('add', '--', 'index.html', 'LICENSE', 'CREDITS.md', 'src', 'vendor', 'assets');
    const empty = git(['hash-object', '-w', '--stdin'], { input: '' });
    stage('update-index', '--add', '--cacheinfo', `100644,${empty},.nojekyll`);
    if (parent && git(['ls-tree', parent, '--', 'CNAME'])) {
      stage('restore', '--staged', `--source=${parent}`, '--', 'CNAME');
    }
    return stage('write-tree');
  } finally {
    for (const file of readdirSync(temp)) unlinkSync(join(temp, file));
    rmdirSync(temp);
  }
}

function run() {
  if (!['build', 'deploy'].includes(command) || args.length > 1 || (args.length && args[0] !== '--dry-run')) {
    throw new Error('用法：npm run build 或 npm run deploy [-- --dry-run]');
  }
  const publish = command === 'deploy' && !preview;
  if (command === 'deploy') {
    const tests = readdirSync(join(root, 'tests')).filter(f => f.endsWith('.test.mjs'));
    execFileSync(process.execPath, ['--test', ...tests.map(f => `tests/${f}`)], {
      cwd: root, stdio: 'inherit',
    });
  }
  if (publish) {
    git(['fetch', '--no-tags', remote, `refs/heads/${branch}:${tracking}`]);
  }
  const parent = git(['for-each-ref', '--format=%(objectname)', tracking]);
  if (publish && !parent) throw new Error(`找不到 ${remote}/${branch} 发布分支。`);
  const tree = snapshot(parent);
  mkdirSync(join(root, 'outputs'), { recursive: true });
  git(['-c', 'core.autocrlf=false', 'archive', '--format=zip', `--output=${archive}`, tree]);
  console.log(`已打包：${archive} (${tree.slice(0, 10)})`);
  if (command === 'build') return;
  if (parent) {
    const diff = git(['diff', '--shortstat', parent, tree]);
    if (!diff) return console.log('静态文件没有变化，无需发布。');
    console.log(`相对 ${remote}/${branch}：${diff}`);
  }
  if (preview) return console.log('预演完成，未创建提交或推送。');

  // A concurrent deployment causes a non-fast-forward rejection, never an overwrite.
  const commit = git(['commit-tree', tree, '-p', parent, '-m', `发布月牙堤 ${tree.slice(0, 10)}`]);
  git(['push', remote, `${commit}:refs/heads/${branch}`]);
  console.log(`已推送 ${commit.slice(0, 10)} 到 ${remote}/${branch}，请在 GitHub Pages 查看部署状态。`);
}

try {
  run();
} catch (error) {
  console.error(`操作失败：${error.message}`);
  process.exitCode = 1;
}
