import { describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 목록 읽기는 여기서 증명하지 않는다. 읽기 상태마다 창이 무엇을 말하는지만 본다. */
let state: unknown;
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));
mock.module('../hooks/use-shared-attempts', () => ({
  useSharedAttempts: () => state
}));

const { SharedAttemptsDialog } = await import('./shared-attempts-dialog');

const today = Temporal.PlainDate.from('2026-12-12');
const window = { fromMonth: '2026-01', throughMonth: '2026-12' };
const attempt = {
  auctionAttemptId: '1',
  openedAt: '2026-12-08T01:00:00Z',
  organizationLabel: '김해중학교',
  title: '1월 축산물',
  displayBidNo: 'R26BK0001'
};

async function openDialog(byArea = false) {
  const user = userEvent.setup();
  const screen = render(
    <SharedAttemptsDialog
      source={{ kind: 'business', workspaceId: '42', registeredBusinessId: '7' }}
      counterpartWorkspaceId='5'
      businessName='청솔푸드'
      counterpartName='오뚜기축산'
      byArea={byArea}
      trigger='함께 넣은 공고 41건'
      today={today}
    />
  );
  await user.click(
    screen.getByRole('button', { name: '청솔푸드 · 오뚜기축산 · 함께 넣은 공고 41건 보기' })
  );
  await screen.findByRole('dialog');
  return screen;
}

describe('함께 넣은 공고 창', () => {
  test('읽는 중에는 기간·건수 없이 정렬만 말한다', async () => {
    state = { kind: 'reading' };
    const screen = await openDialog();

    expect(screen.getByText('청솔푸드, 오뚜기축산 두 곳이 함께 넣은 공고')).toBeTruthy();
    expect(screen.getByText('최근 개찰일 순')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('읽지 못하면 넣을 지역 기준일 때 겹치는 공고를 읽지 못했다고 말한다', async () => {
    state = { kind: 'failed', retry: () => undefined };
    const screen = await openDialog(true);

    expect(screen.getByText('청솔푸드 · 오뚜기축산 겹치는 공고')).toBeTruthy();
    expect(screen.getByText('넣을 지역 기준 · 최근 개찰일 순')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('겹치는 공고');
  });

  test('공고가 없으면 없다고 말한다', async () => {
    state = { kind: 'ready', list: { window, total: 0, attempts: [] } };
    const screen = await openDialog();

    expect(screen.getByText('함께 넣은 공고가 없어요')).toBeTruthy();
    expect(screen.getByText('2026-01~2026-12 · 0건 · 최근 개찰일 순')).toBeTruthy();
  });

  test('상한에 잘렸으면 표 아래에 몇 건 중 몇 건인지 말한다', async () => {
    state = { kind: 'ready', list: { window, total: 41, attempts: [attempt] } };
    const screen = await openDialog();

    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('12-08')).toBeTruthy();
    expect(screen.getByText('R26BK0001')).toBeTruthy();
    expect(screen.getByText('41건 중 최근 1건')).toBeTruthy();
  });
});
