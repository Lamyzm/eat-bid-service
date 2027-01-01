import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { doubleClickMs } from '@/shared/lib/use-click-guard';

import { useRemovedNotice } from '../hooks/use-removed-notice';
import { RemovedNotice } from './removed-notice';

/** 서버 왕복은 여기서 증명하지 않는다. 삭제를 어떻게 한 번 더 묻고 초점을 어디로 보내는지만 본다. */
let revoked: string[][] = [];
let refuses = false;
let refreshed = 0;
const real = await import('@/api/operator');
// 바꿔 끼운 뒤에는 `real`도 바뀐 것을 준다.
const { revokeCustomerBusiness } = real.operatorQueries;
mock.module('@/api/operator', () => ({
  ...real,
  operatorQueries: {
    ...real.operatorQueries,
    revokeCustomerBusiness: (...target: [workspaceId: string, businessId: string]) => ({
      ...revokeCustomerBusiness(...target),
      mutationFn: async () => {
        revoked.push(target);
        if (refuses) throw new Error('끊김');
      }
    })
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({
    refresh: () => {
      refreshed += 1;
    }
  })
}));

const { RevokeBusiness } = await import('./revoke-business');

beforeEach(() => {
  revoked = [];
  refreshed = 0;
  refuses = false;
});

/** 알림은 실제 화면처럼 삭제한 자리 밖에 선다. */
function Board() {
  const { removedNumber, noticeRef, announceRemoved } = useRemovedNotice();
  return (
    <>
      <RemovedNotice ref={noticeRef} number={removedNumber} />
      <RevokeBusiness
        workspaceId='42'
        business={{ registeredBusinessId: '7', label: '예시푸드', businessNumber: '9000010023' }}
        onRemoved={announceRemoved}
      />
    </>
  );
}

function renderRevoke() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Board />
    </QueryClientProvider>
  );
}

const START = { name: '사업장 삭제, 예시푸드' } as const;

/** 확인 창을 열고, 두 번 누르기로 보는 시간이 지난 뒤의 창을 준다. */
async function openConfirm() {
  const user = userEvent.setup();
  const screen = renderRevoke();
  await user.click(screen.getByRole('button', START));
  const confirm = within(screen.getByRole('alertdialog', { name: '예시푸드 삭제' }));
  await Bun.sleep(doubleClickMs);
  return { user, screen, confirm };
}

describe('사업장 삭제', () => {
  test('누르면 어느 사업장인지 묻고, 취소에서 시작하며 Escape로 닫으면 누른 단추로 돌아온다', async () => {
    const { user, screen, confirm } = await openConfirm();
    expect(confirm.getByText('900-00-10023')).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(confirm.getByRole('button', { name: '취소' }))
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', START));
    expect(revoked).toEqual([]);
  });

  test('삭제하면 한 번만 보내고, 삭제했다는 글로 초점을 보낸 뒤 화면을 새로 읽는다', async () => {
    const { user, screen, confirm } = await openConfirm();
    await user.dblClick(confirm.getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(refreshed).toBe(1));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(revoked).toEqual([['42', '7']]);
    expect(document.activeElement).toBe(screen.getByText('900-00-10023 사업장을 삭제했어요'));
    expect((screen.getByRole('button', START) as HTMLButtonElement).disabled).toBe(true);
  });

  test('삭제하지 못하면 창에서 말하고 다시 시도할 수 있다', async () => {
    refuses = true;
    const { user, screen, confirm } = await openConfirm();
    await user.click(confirm.getByRole('button', { name: '삭제' }));
    expect((await confirm.findByRole('alert')).textContent).toBe(
      '삭제하지 못했어요. 다시 시도해 주세요.'
    );

    refuses = false;
    await user.click(confirm.getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(revoked).toHaveLength(2);
  });

  test('인터넷이 끊겨 있으면 다시 이어질 때까지 기다리지 않고 실패로 끝낸다', async () => {
    refuses = true;
    const { user, confirm } = await openConfirm();
    onlineManager.setOnline(false);
    try {
      await user.click(confirm.getByRole('button', { name: '삭제' }));
      expect(await confirm.findByRole('alert')).toBeTruthy();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});
