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
