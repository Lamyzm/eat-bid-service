import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import type { BulkTerm } from '../hooks/use-bulk-extension';
import { BulkBar } from './bulk-bar';

afterEach(cleanup);

/** 보내기와 결과는 화면 시험이 본다. 여기서는 이 줄이 무엇을 언제 보내게 하는지만 본다. */
function show(
  change: {
    readonly pending?: boolean;
    readonly failed?: boolean;
    readonly takeFocus?: boolean;
    readonly unseen?: readonly ReturnType<typeof customerRow>[];
  } = {}
) {
  const sent: BulkTerm[] = [];
  const screen = render(
    <BulkBar
      customers={[customerRow()]}
      unseen={change.unseen ?? []}
      nameOf={() => '해들푸드'}
      pending={change.pending ?? false}
      failed={change.failed ?? false}
      takeFocus={change.takeFocus ?? false}
      onSend={(term) => sent.push(term)}
      onCancel={() => {}}
    />
  );
  return { sent, screen };
}

describe('일괄 연장 줄', () => {
  test('사유를 고르기 전에는 연장 단추가 꺼져 있고, 연장 단추는 폼을 보내는 단추다', () => {
    const { screen } = show();
    const submit = screen.getByRole('button', { name: '연장 선택한 고객 1명' });
    expect(submit.getAttribute('type')).toBe('submit');
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: '취소' }).getAttribute('type')).toBe('button');
  });

  test('고른 기간과 사유를 보낸다', async () => {
    const user = userEvent.setup();
    const { sent, screen } = show();
    await user.click(screen.getByRole('combobox', { name: '사유' }));
    await user.click(await screen.findByRole('option', { name: '입금' }));
    await user.click(screen.getByRole('button', { name: '연장 선택한 고객 1명' }));
    await waitFor(() => expect(sent).toEqual([{ months: 3, reason: 'payment' }]));
  });

  test('보내는 동안은 취소할 수 없다', () => {
    const { screen } = show({ pending: true });
    expect((screen.getByRole('button', { name: '취소' }) as HTMLButtonElement).disabled).toBe(true);
  });

  test('보내지 못했으면 줄 안에서 알리고 단추가 다시 시도로 바뀐다', () => {
    const { screen } = show({ failed: true });
    expect(screen.getByRole('alert').textContent).toBe('연장하지 못했어요');
    expect(screen.getByRole('button', { name: '다시 시도 선택한 고객 1명' })).toBeTruthy();
  });

  test('보내지 못한 고객이 지금 목록에서 고른 줄로 보이지 않으면 이름을 함께 적는다', () => {
    const { screen } = show({ failed: true, unseen: [customerRow()] });
    expect(screen.getByRole('alert').textContent).toBe('연장하지 못했어요 · 해들푸드');
  });

  test('결과를 닫고 돌아온 줄은 초점을 이어받는다', () => {
    const { screen } = show({ takeFocus: true });
    expect(document.activeElement).toBe(screen.getByRole('region', { name: '일괄 연장' }));
  });
});
