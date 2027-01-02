import { expect, test } from '@playwright/test';
import { execFile } from 'node:child_process';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { holdOpen } from '../customer-check/hold-open.mjs';
import { newResultDirectory, openDirectory } from '../customer-check/result-directory.mjs';
import { E2E_FAKE_EAT_ORIGIN, E2E_SITE_ORIGIN } from './ports.mjs';
import { openTrialBench } from './trial-bench.mjs';

// 점검이 끝난 크롬을 명령줄로 이어서 누르는 길(#1698)이다. Playwright의 이름 붙이기와 명령줄에 기대어, 판을 올릴 때 여기서 깨지는지 본다.
const EXTENSION_DIRECTORY = process.env.EATBID_EXTENSION_DIR ?? path.resolve(import.meta.dirname, '../.output/chrome-mv3');
const SESSION = 'fake-eatbid-session=1; Path=/; HttpOnly; SameSite=Lax';
const NOTICE = { firmName: '예시푸드', businessNumber: '900-00-00016', bidNo: 'E261204-702470-0', baseAmount: '3960000' };

const drive = async (...command: string[]) => (await promisify(execFile)(process.execPath, [path.resolve(import.meta.dirname, '../customer-check/drive.mjs'), ...command])).stdout;

test('열어 둔 크롬에서 확장 패널을 읽고 값을 넣은 뒤, 끝내면 표지가 지워진다', async ({ request }) => {
  test.setTimeout(90_000);
  await request.get(`${E2E_SITE_ORIGIN}/__reset`);
  const root = await mkdtemp(path.join(tmpdir(), 'customer-check-'));
  process.env.EATBID_CUSTOMER_CHECK_DIR = root;
  const bench = await openTrialBench({ siteOrigin: E2E_SITE_ORIGIN, fakeEatOrigin: E2E_FAKE_EAT_ORIGIN, extensionDirectory: EXTENSION_DIRECTORY, requestCookies: async () => [SESSION] });
  try {
    const { directory } = await newResultDirectory();
    const held = holdOpen(bench, { directory, siteOrigin: E2E_SITE_ORIGIN, notice: NOTICE });
    // 열지 못하면 여기서 그 까닭으로 실패한다. 표지만 기다리면 까닭을 알 수 없다.
    await Promise.race([held, expect.poll(openDirectory, { timeout: 30_000 }).toBe(directory)]);

    // 처음 보이는 탭이 사이트여야 처음 쓰는 쪽이 빈 화면을 보지 않는다.
    expect(await drive('tab-list')).toMatch(new RegExp(`0: \\(current\\).*${E2E_SITE_ORIGIN}/home`, 'u'));
    await drive('tab-select', '2');
    const panel = await drive('snapshot');
    expect(panel).toContain('88.463%');
    const fillButton = /button "[^"]*금액 칸에 넣기"[^\n]*\[ref=(\w+)\]/u.exec(panel)?.[1];
    await drive('click', fillButton ?? '넣기 단추 없음');
    await drive('tab-select', '1');
    await expect.poll(() => drive('snapshot')).toContain('3,503,135');

    await drive('stop');
    await held;
    expect(await openDirectory()).toBeNull();
  } finally {
    await bench.close();
    delete process.env.EATBID_CUSTOMER_CHECK_DIR;
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
  await expect(access(bench.profileDirectory)).rejects.toThrow();
});
