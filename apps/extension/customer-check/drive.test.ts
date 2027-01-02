import { afterEach, beforeEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'customer-check-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function drive(...command: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync(['node', path.join(import.meta.dir, 'drive.mjs'), '--', ...command], { env: { ...process.env, EATBID_CUSTOMER_CHECK_DIR: root } });
  return { exitCode, text: `${stdout}${stderr}` };
}

function openCheck() {
  const directory = path.join(root, 'result');
  mkdirSync(directory);
  writeFileSync(path.join(root, 'open.json'), JSON.stringify({ directory }));
  return directory;
}

test('열어 둔 점검이 없으면 누르지 않고 여는 방법을 말한다', () => {
  const { exitCode, text } = drive('snapshot');
  expect(exitCode).toBe(1);
  expect(text).toContain('--keep-open');
});

test('쿠키와 요청 머리를 보이거나 아무 코드나 돌리는 명령은 받지 않는다', () => {
  openCheck();
  for (const command of ['cookie-list', 'state-save', 'localstorage-list', 'requests', 'request-headers', 'eval', 'run-code']) {
    const { exitCode, text } = drive(command);
    expect(exitCode).toBe(1);
    expect(text).toContain('쓸 수 있는 명령은');
  }
}, 20_000);

test('stop은 열어 둔 점검의 폴더에 끝내라는 표지를 남긴다', () => {
  const directory = openCheck();
  expect(drive('stop').exitCode).toBe(0);
  expect(existsSync(path.join(directory, '.stop'))).toBe(true);
});
