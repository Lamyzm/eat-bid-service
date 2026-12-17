import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorContactSettingV1Response } from '@/api/operator';

import { CONTACT_SETTING_MUTATION_KEY } from '../utils/contact-setting-mutation';
import { BankPane } from './bank-pane';

const saved: OperatorContactSettingV1Response = {
  contact: { phoneNumber: null, bankAccount: null },
  updatedAt: null,
  updatedByPrincipalId: null
};

function show() {
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <BankPane saved={saved} onSaved={() => undefined} />
    </QueryClientProvider>
  );
  return { view, client };
}

describe('입금 계좌 칸', () => {
  test('반쪽만 적고 저장하면 빈 칸마다 그 칸 아래에 적어 달라는 글이 뜬다', async () => {
    const { view } = show();
    const user = userEvent.setup();

    await user.type(view.getByLabelText('은행'), '국민');
    await user.click(view.getByRole('button', { name: '저장' }));

    const account = view.getByLabelText('계좌번호');
    await waitFor(() => expect(account.getAttribute('aria-invalid')).toBe('true'));
    expect(view.container.textContent).toContain('계좌번호를 적어 주세요.');
    view.unmount();
  });

  test('다른 칸이 저장 중이면 검증보다 먼저 제출을 막아 오류 글을 띄우지 않는다', async () => {
    const { view, client } = show();
    const user = userEvent.setup();
    await user.type(view.getByLabelText('은행'), '국민');

    // 전화번호 칸의 저장이 끝나지 않은 채 진행 중인 상황이다.
    act(() => {
      void client
        .getMutationCache()
        .build(client, {
          mutationKey: CONTACT_SETTING_MUTATION_KEY,
          mutationFn: () => new Promise(() => undefined)
        })
        .execute(undefined);
    });
    const button = view.getByRole('button', { name: '저장' });
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(true));
    // 단추가 꺼져도 제출 자체가 오면(다른 길로 낸 제출) 폼이 검증보다 먼저 막는다.
    fireEvent.submit(view.getByRole('form', { name: '입금 계좌' }));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(view.getByLabelText('계좌번호').getAttribute('aria-invalid')).toBeNull();
    expect(view.container.textContent).not.toContain('계좌번호를 적어 주세요.');
    view.unmount();
  });
});
