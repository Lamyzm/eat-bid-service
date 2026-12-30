import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복과 목록 읽기는 여기서 증명하지 않는다. 폼 틀로 옮긴 창이 어떤 키·단추로 저장되는지만 본다. */
const area = (code: string, label: string) => ({
  codeValueId: code,
  code,
  scheme: 'eat:eligibility-area',
  label
});
const groups = [{ all: area('15000', '경남/전체'), parts: [area('15653', '경남/김해시')] }];
let catalog: unknown = { kind: 'ready', groups, index: new Map() };
mock.module('../hooks/use-area-catalog', () => ({
  useAreaCatalog: () => catalog
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));
const real = await import('@/api/operator');
let saved: (readonly string[])[] = [];
const refuse = () => Promise.reject(new Error('보내지 못함'));
let answer: () => Promise<unknown> = refuse;
mock.module('@/api/operator', () => ({
  ...real,
  setOperatorBusinessAreas: async (_w: string, _b: string, ids: readonly string[]) => {
    saved.push(ids);
    return answer();
  }
}));

const { AreaDialog } = await import('./area-dialog');

afterEach(cleanup);
beforeEach(() => {
  saved = [];
  answer = refuse;
  catalog = { kind: 'ready', groups, index: new Map() };
});

async function open(current: readonly ReturnType<typeof area>[] = []) {
  const user = userEvent.setup();
  const screen = render(
    <QueryClientProvider client={new QueryClient()}>
      <AreaDialog
        workspaceId='7'
        registeredBusinessId='3'
        businessName='해들푸드'
        current={current}
        trigger='지역 정하기'
      />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: '해들푸드 지역 정하기' }));
  await screen.findByRole('dialog');
  return { user, screen };
}

describe('넣을 지역 창', () => {
  test('지역 체크박스나 찾기 칸에서 Enter를 눌러도 저장하지 않는다', async () => {
    const { user, screen } = await open();
    const gimhae = screen.getByRole('checkbox', { name: '경남/김해시' });
    await user.click(gimhae);
    expect(gimhae.getAttribute('aria-checked')).toBe('true');

    gimhae.focus();
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('searchbox', { name: '참가제한지역 찾기' }));
    await user.keyboard('김해{Enter}');

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(saved).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  test('저장 단추만 폼을 보내고, 칩 지우기·닫기는 보내지 않는 단추다', async () => {
    const { user, screen } = await open();
    await user.click(screen.getByRole('checkbox', { name: '경남/김해시' }));

    expect(screen.getByRole('button', { name: /김해시 지우기/ }).getAttribute('type')).toBe(
      'button'
    );
    expect(screen.getByRole('button', { name: '닫기' }).getAttribute('type')).toBe('button');
    const submit = screen.getByRole('button', { name: '저장' });
    expect(submit.getAttribute('type')).toBe('submit');

    await user.click(submit);
    await waitFor(() => expect(saved).toEqual([['15653']]));
  });

  test('저장하는 동안에는 지역이 바뀌지 않아, 보낸 것과 다른 지역이 저장된 것처럼 닫히지 않는다', async () => {
    let refuseNow = () => {};
    answer = () =>
      new Promise((_resolve, reject) => {
        refuseNow = () => reject(new Error('보내지 못함'));
      });
    const { user, screen } = await open();
    const whole = () => screen.getByRole('checkbox', { name: '경남/전체' });
    await user.click(screen.getByRole('checkbox', { name: '경남/김해시' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(saved).toEqual([['15653']]));
    await user.click(whole());
    expect(whole().getAttribute('aria-checked')).toBe('false');

    refuseNow();
    await screen.findByRole('alert');
    await user.click(whole());
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(saved.length).toBe(2));
    expect(saved[1]?.toSorted()).toEqual(['15000', '15653']);
  });

  test('찾는 말에 맞는 지역이 없으면 없다고 말하고, 지역 목록을 읽는 중·못 읽음을 목록 자리에서 말한다', async () => {
    const { user, screen } = await open();
    await user.type(screen.getByRole('searchbox', { name: '참가제한지역 찾기' }), '부산');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/없어요/)).toBeTruthy();
    screen.unmount();

    catalog = { kind: 'reading' };
    const reading = await open();
    expect(reading.screen.queryByRole('checkbox')).toBeNull();
    expect(reading.screen.queryByRole('alert')).toBeNull();
    reading.screen.unmount();

    catalog = { kind: 'failed', retry: () => undefined };
    const failed = await open();
    expect(failed.screen.getByRole('alert').textContent).toContain('지역 목록');
  });

  test('정해 둔 지역을 모두 빼면 단추가 `지역 지우기`를 말하고, 바뀐 것이 없으면 꺼져 있다', async () => {
    const { user, screen } = await open([area('15653', '경남/김해시')]);
    expect((screen.getByRole('button', { name: '저장' }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('checkbox', { name: '경남/김해시' }));
    expect(screen.getByRole('button', { name: '지역 지우기' })).toBeTruthy();
  });
});
