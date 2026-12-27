const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { gitGetStatus, gitSwitchBranch } = require('../dist-electron/gitService');

test('create and switch local branches without overwriting work', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-branches-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd: dir, windowsHide: true });
  git('init', '-q', '-b', 'main');
  const file = path.join(dir, 'file.txt');
  await fs.writeFile(file, 'base');
  git('add', 'file.txt');
  git('commit', '-qm', 'base');
  const name = 'feature/тест';
  assert.equal((await gitSwitchBranch(dir, name, true)).ok, true);
  const status = await gitGetStatus(dir);
  assert.equal(status.branch, name);
  assert.deepEqual(status.branches, [name, 'main']);
  for (const invalid of [name, '--force', 'bad name']) {
    assert.equal((await gitSwitchBranch(dir, invalid, true)).ok, false);
  }
  await fs.writeFile(file, 'feature');
  git('commit', '-qam', 'feature');
  await fs.writeFile(file, 'unsaved');
  assert.equal((await gitSwitchBranch(dir, 'main', false)).ok, false);
  assert.equal(await fs.readFile(file, 'utf8'), 'unsaved');
  assert.equal((await gitGetStatus(dir)).branch, name);
  git('commit', '-qam', 'save');
  assert.equal((await gitSwitchBranch(dir, 'main', false)).ok, true);
  assert.equal(await fs.readFile(file, 'utf8'), 'base');
});

test('staged and unstaged diffs use distinct baselines from a nested project', async t => {
  const { gitGetWorkingDiff } = require('../dist-electron/gitService');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-diff-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const project = path.join(dir, 'demo');
  await fs.mkdir(project);
  const file = path.join(project, 'Module.bsl');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: dir, windowsHide: true });
  git('init', '-q');
  await fs.writeFile(file, '\uFEFFone\r\n');
  git('add', '.');
  git('commit', '-qm', 'base');
  await fs.writeFile(file, 'two\n');
  git('add', '.');
  await fs.writeFile(file, 'three\n');
  const staged = await gitGetWorkingDiff(project, 'demo/Module.bsl', 'staged');
  const working = await gitGetWorkingDiff(project, 'demo/Module.bsl', 'unstaged');
  const watcher = await gitGetWorkingDiff(project, 'Module.bsl');
  assert.deepEqual([staged.original, staged.modified], ['one\n', 'two\n']);
  assert.deepEqual([working.original, working.modified], ['two\n', 'three\n']);
  assert.deepEqual([watcher.original, watcher.modified], ['one\n', 'three\n']);
});

test('git stash push (default and custom name), apply, pop, drop', async t => {
  const {
    formatDefaultStashName,
    gitStashPush,
    gitStashApply,
    gitStashDrop,
  } = require('../dist-electron/gitService');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-stash-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd: dir, windowsHide: true });
  git('init', '-q', '-b', 'main');
  const file = path.join(dir, 'file.txt');
  await fs.writeFile(file, 'base');
  git('add', 'file.txt');
  git('commit', '-qm', 'base');

  // Default stash name format
  const sampleDate = new Date(2026, 11, 26, 21, 45);
  assert.equal(formatDefaultStashName('feature/abc', sampleDate), 'feature/abc 26.12.2026 21:45');

  // Push with default name (empty string)
  await fs.writeFile(file, 'edit1');
  const p1 = await gitStashPush(dir, '');
  assert.equal(p1.ok, true);
  assert.equal(await fs.readFile(file, 'utf8'), 'base');

  let st = await gitGetStatus(dir);
  assert.equal(st.stashes.length, 1);
  assert.match(st.stashes[0].message, /main \d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/);

  // Push with custom name + untracked file
  await fs.writeFile(path.join(dir, 'newfile.txt'), 'hello');
  const p2 = await gitStashPush(dir, 'my-custom-stash');
  assert.equal(p2.ok, true);
  st = await gitGetStatus(dir);
  assert.equal(st.stashes.length, 2);
  assert.match(st.stashes[0].message, /my-custom-stash/);

  // Apply (keeps stash in list)
  assert.equal(st.stashes[0].ref, 'stash@{0}');
  assert.equal(st.stashes[1].ref, 'stash@{1}');
  const ap = await gitStashApply(dir, st.stashes[0].ref, false);
  assert.equal(ap.ok, true);
  assert.equal(await fs.readFile(path.join(dir, 'newfile.txt'), 'utf8'), 'hello');
  st = await gitGetStatus(dir);
  assert.equal(st.stashes.length, 2);

  // Drop stash@{0}
  const dr = await gitStashDrop(dir, st.stashes[0].ref);
  assert.equal(dr.ok, true);
  st = await gitGetStatus(dir);
  assert.equal(st.stashes.length, 1);

  // Pop remaining stash@{0}
  assert.equal(st.stashes[0].ref, 'stash@{0}');
  const pop = await gitStashApply(dir, st.stashes[0].ref, true);
  assert.equal(pop.ok, true);
  assert.equal(await fs.readFile(file, 'utf8'), 'edit1');
  st = await gitGetStatus(dir);
  assert.equal(st.stashes.length, 0);
});

test('git fetch, fetch --prune, pull, pull --rebase, push, force push', async t => {
  const { gitFetch, gitPull, gitPush } = require('../dist-electron/gitService');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-remote-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const bare = path.join(tmp, 'origin.git');
  const work1 = path.join(tmp, 'work1');
  const work2 = path.join(tmp, 'work2');
  const run = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', ...args], { cwd, windowsHide: true });

  await fs.mkdir(bare);
  run(bare, 'init', '--bare', '-q');
  run(tmp, 'clone', '-q', bare, work1);
  run(work1, 'checkout', '-qb', 'main');
  await fs.writeFile(path.join(work1, 'a.txt'), 'v1');
  run(work1, 'add', '.');
  run(work1, 'commit', '-qm', 'c1');
  run(work1, 'push', '-qu', 'origin', 'main');

  run(tmp, 'clone', '-q', bare, work2);
  run(work2, 'checkout', '-q', 'main');

  // work1 pushes v2
  await fs.writeFile(path.join(work1, 'a.txt'), 'v2');
  run(work1, 'commit', '-qam', 'c2');
  assert.equal((await gitPush(work1, 'none')).ok, true);

  // work2 fetches & pulls
  assert.equal((await gitFetch(work2, false)).ok, true);
  assert.equal((await gitFetch(work2, true)).ok, true);
  assert.equal((await gitPull(work2, false)).ok, true);
  assert.equal(await fs.readFile(path.join(work2, 'a.txt'), 'utf8'), 'v2');

  // work2 amends and force-pushes with --force-with-lease
  await fs.writeFile(path.join(work2, 'a.txt'), 'v2-amended');
  run(work2, 'commit', '-qa', '--amend', '-m', 'c2-amended');
  assert.equal((await gitPush(work2, 'none')).ok, false);
  assert.equal((await gitPush(work2, 'force-with-lease')).ok, true);

  // work2 amends again and force-pushes with -f
  await fs.writeFile(path.join(work2, 'a.txt'), 'v2-force');
  run(work2, 'commit', '-qa', '--amend', '-m', 'c2-force');
  assert.equal((await gitPush(work2, 'force')).ok, true);

  // work1 pulls with rebase after reset
  run(work1, 'reset', '--hard', 'HEAD~1');
  assert.equal((await gitPull(work1, true)).ok, true);
  assert.equal(await fs.readFile(path.join(work1, 'a.txt'), 'utf8'), 'v2-force');
});
