/** @module 책임: 펼친 이용권 칸 — 왼쪽 남은 날과 연장하는 길(문의 전화·입금 계좌), 오른쪽 이용권이 있을 때와 없을 때 — 을 그린다. */
'use client';

import type { MyReadinessPass } from '@/api/account';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { ContactLine } from '@/app/(workspace)/account/_components/contact-line';
import {
  useOperatorContact,
  useReadiness
} from '@/app/(workspace)/account/_hooks/use-account-reads';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { valueOrNull, type ReadState } from '@/app/(workspace)/account/_utils/read-state';
import { passView } from '../utils/present-pass';
import { PassNumber } from './pass-number';
import { PassTable } from './pass-table';

export default function PassFull() {
  const readiness = useReadiness();
  return (
    <TileFull>
      <TileSide>
        <PassState pass={passOf(readiness)} />
        <div className='mt-auto grid gap-2'>
          <BankLine />
          <ContactLine />
        </div>
      </TileSide>
      <TileSheet title='이용권이 있을 때와 없을 때'>
        <PassTable />
      </TileSheet>
    </TileFull>
  );
}

function passOf(readiness: ReturnType<typeof useReadiness>): ReadState<MyReadinessPass> {
  return readiness.kind === 'ready' ? { kind: 'ready', value: readiness.value.pass } : readiness;
}

function PassState({ pass }: { readonly pass: ReadState<MyReadinessPass> }) {
  const { today } = useAccountScope();
  switch (pass.kind) {
    case 'pending':
      return <Skeleton className='h-24 w-2/3 bg-tile-track' />;
    case 'failed':
      return (
        // 실패 덩이는 흰 판이라 칸의 글자색을 물려받으면 보이지 않는다.
        <div className='text-ink-1'>
          <ReadFailure subject='이용권' onRetry={pass.retry} />
        </div>
      );
    case 'ready': {
      const view = passView(pass.value, today);
      return (
        <>
          <PassNumber view={view} />
          <p className='text-body font-semibold'>{view.caption}</p>
          <p className='text-control text-tile-sub'>
            {pass.value.state === 'active'
              ? '입금이 확인되면 연장돼요'
              : '이용권은 전화로 문의해 주세요'}
          </p>
        </>
      );
    }
  }
}

/** 운영 설정에 계좌가 있을 때만 보인다(ADR 0089 결정 7). */
function BankLine() {
  const account = valueOrNull(useOperatorContact())?.contact.bankAccount ?? null;
  if (account === null) return null;
  return (
    <p className='flex flex-wrap items-baseline justify-between gap-x-3 rounded-control bg-tile-ink/7 px-4 py-2.5 text-label font-semibold'>
      <span>입금 계좌</span>
      <span className='tabular-nums'>
        {account.bankName} {account.accountNumber} {account.accountHolder}
      </span>
    </p>
  );
}
