import { describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorFirmSharedCustomersV1Response } from '@/api/operator';

import type { FirmSharedState } from '../hooks/use-firm-shared';

/** 판 읽기는 hook이 `{ kind }`로 이미 갈랐다. 여기서는 그 갈래마다 판이 무엇을 그리는지만 본다. */
let state: FirmSharedState = { kind: 'reading' };
mock.module('../hooks/use-firm-shared', () => ({ useFirmShared: () => state }));

const { FirmSharedPanel } = await import('./firm-shared-panel');

const today = Temporal.PlainDate.from('2026-12-12');

function show(next: FirmSharedState) {
  state = next;
  return render(<FirmSharedPanel supplierPartyId='7' firmName='예시식품' today={today} />);
}

function boardWith(attemptCount: number): OperatorFirmSharedCustomersV1Response {
  return {
    window: { fromMonth: '2026-01', throughMonth: '2026-12' },
    firm: {
      attemptCount,
      counterparts: [],
      counterpartCount: 0,
      uncountableCounterparts: [],
      uncountableCount: 0
    }
  } as unknown as OperatorFirmSharedCustomersV1Response;
}

describe('업체와 같은 공고에 넣은 고객 판', () => {
  test('읽는 중이면 머리 요약 없이 뼈대만 그린다', () => {
    const screen = show({ kind: 'reading' });
    expect(screen.getByRole('heading').textContent).toBe('같은 공고에 넣은 고객');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.container.querySelector('[data-slot="skeleton"]')).not.toBeNull();
  });

  test('읽지 못하면 머리 요약 없이 실패 줄과 다시 읽기 단추를 그리고, 단추가 다시 읽기를 부른다', async () => {
    let retried = 0;
    const screen = show({ kind: 'failed', retry: () => (retried += 1) });
    expect(screen.getByRole('heading').textContent).toBe('같은 공고에 넣은 고객');
    const alert = screen.getByRole('alert');
    await userEvent.setup().click(screen.getByRole('button'));
    expect(retried).toBe(1);
    expect(alert.textContent).not.toBe('');
  });

  test('읽었으면 머리에 기간과 이 업체 투찰 건수를 달고 줄을 그린다', () => {
    const screen = show({ kind: 'ready', board: boardWith(0) });
    expect(screen.getByRole('heading').textContent).toBe('같은 공고에 넣은 고객');
    expect(screen.getByText('2026-01~2026-12 ·')).toBeTruthy();
    expect(screen.getByText('예시식품 투찰 0건')).toBeTruthy();
    expect(screen.getByText('이 기간에 투찰한 공고가 없어요')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });
});
