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
mock.module('../hooks/use-area-catalog', () => ({
  useAreaCatalog: () => ({ kind: 'ready', groups, index: new Map() })
}));
const real = await import('@/api/operator');
let saved: (readonly string[])[] = [];
mock.module('@/api/operator', () => ({
  ...real,
  setOperatorBusinessAreas: async (_w: string, _b: string, ids: readonly string[]) => {
    saved.push(ids);
    throw new Error('보내지 못함');
  }
}));

const { AreaDialog } = await import('./area-dialog');

afterEach(cleanup);
beforeEach(() => {
  saved = [];
});

async function open() {
  const user = userEvent.setup();
  const screen = render(
    <QueryClientProvider client={new QueryClient()}>
      <AreaDialog
        workspaceId='7'
        registeredBusinessId='3'
        businessName='청솔푸드'
        current={[]}
        trigger='지역 정하기'
      />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: '청솔푸드 지역 정하기' }));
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
});
