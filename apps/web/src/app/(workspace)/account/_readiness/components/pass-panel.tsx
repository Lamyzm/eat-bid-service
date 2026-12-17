/**
 * @module 책임: 넓은 화면(판 폭 1760부터) 오른쪽에 서는 이용권 판 — 상태·만료일·연장 길(`입금 확인 뒤 연장`)·문의 — 을 그린다. 금액·입금
 * 계좌·청구서는 요금 방식이 정해질 때까지 두지 않는다(10-next-batch §10.2·§10.5 1번, PDR-0016 머리, #317).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { Skeleton } from '@/shared/ui/skeleton';

import { passRow } from '@/app/(workspace)/account/_utils/readiness-view';
import { OperatorContactLine } from './operator-contact-line';

function Item({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className='grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-3'>
      <dt className='text-label text-ink-3'>{label}</dt>
      <dd className='text-label font-semibold'>{children}</dd>
    </div>
  );
}

export function PassPanel({ scope }: { readonly scope: PrivateWorkspaceScope }) {
  const readiness = useQuery(accountQueries.readiness(scope));
  const pass = readiness.data === undefined ? null : passRow(readiness.data.pass);
  return (
    <section aria-labelledby='pass-panel-title' className='grid gap-3 rounded-panel bg-panel p-5'>
      <h2 id='pass-panel-title' className='text-body font-bold'>
        이용권
      </h2>
      {readiness.isError ? (
        <p className='text-label'>
          {customerStateCopy('cell.read-failed', { subject: '이용권' }).title}
        </p>
      ) : (
        <dl className='grid gap-2'>
          <Item label='상태'>
            {pass === null ? <Skeleton className='h-5 w-20' /> : pass.status}
          </Item>
          {pass?.expiresOn ? (
            <Item label='만료일'>
              <span className='tabular-nums'>{pass.expiresOn}</span>
            </Item>
          ) : null}
          {pass?.renewal ? <Item label='연장'>{pass.renewal}</Item> : null}
          <OperatorContactLine scope={scope} variant='item' />
        </dl>
      )}
      {pass?.fact ? <p className='text-label text-ink-2'>{pass.fact}</p> : null}
    </section>
  );
}
