/**
 * @module 책임: 내 계정 맨 앞의 준비 순서 판 — 로그인 계정과 세 줄(사업장·이용권·크롬 확장)의 번호·체크, 상태 값, 줄마다 행동 하나와 지금 줄
 * 표시를 그린다(PDR-0017 결정 2·3·5·6, onboarding spec §1.2, #1065). 이용권·확장 줄은 준비 상태 조회 하나에서 오고, 그 조회가 실패해도
 * 사업장 줄은 사업장 목록에서 따로 선다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { cn } from '@/shared/lib/cn';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { businessInfo } from '@/shell/site/business-info';

import { ExtensionActions } from '../_extension/components/extension-actions';
import { currentStep, extensionRow, passRow, type ReadinessStep } from '../_utils/readiness-view';
import { ContactPhoneRow } from './contact-phone-row';

function Mark({
  done,
  current,
  index
}: {
  readonly done: boolean;
  readonly current: boolean;
  readonly index: number;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-7 items-center justify-center rounded-full text-label font-bold',
        done
          ? 'bg-brand-weak text-brand-strong'
          : current
            ? 'bg-ink-1 text-panel'
            : 'bg-press text-ink-2'
      )}
    >
      {done ? (
        <svg
          viewBox='0 0 16 16'
          className='size-3.5'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
        >
          <path d='M3 8.5l3 3 7-7' />
        </svg>
      ) : (
        index
      )}
    </span>
  );
}

function Row({
  index,
  label,
  status,
  done,
  current,
  children
}: {
  readonly index: number;
  readonly label: string;
  readonly status: ReactNode;
  readonly done: boolean;
  readonly current: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <li
      aria-current={current ? 'step' : undefined}
      className='grid grid-cols-[1.75rem_4.5rem_minmax(0,1fr)] items-start gap-x-2.5 border-t border-line py-3 first:border-t-0'
    >
      <Mark done={done} current={current} index={index} />
      <span className='pt-0.5 text-body font-semibold'>{label}</span>
      <div className='grid gap-2 pt-0.5 text-label'>
        <span className='text-body'>
          {status}
          {done ? <span className='sr-only'>, 끝남</span> : null}
        </span>
        {children}
      </div>
    </li>
  );
}

export function ReadinessPanel({
  scope,
  accountLabel,
  businessCount,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  /** 어느 Google 계정으로 들어왔는지(12-09 사고). 이름이 없으면 가린 메일이다. */
  readonly accountLabel: string;
  /** 사업장 목록을 아직 못 읽었으면 null이다. 사업장 줄은 이 값에서 서고 준비 상태 조회와 묶이지 않는다. */
  readonly businessCount: number | null;
  readonly canWrite: boolean;
}) {
  const readiness = useQuery(accountQueries.readiness(scope));
  const contact = useQuery(accountQueries.operatorContact(scope));
  const pass = readiness.data === undefined ? null : passRow(readiness.data.pass);
  const extension = readiness.data === undefined ? null : extensionRow(readiness.data.businesses);
  const step: ReadinessStep | null =
    businessCount === null
      ? null
      : currentStep({
          businessCount,
          passDone: pass?.done ?? false,
          extensionDone: extension?.done ?? false
        });
  const operatorPhone = contact.data?.contact.phoneNumber ?? null;

  return (
    <section aria-labelledby='readiness-title' className='rounded-panel bg-panel p-5'>
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1'>
        <h2 id='readiness-title' className='text-body font-bold'>
          준비 순서
        </h2>
        <span className='text-label text-ink-3'>
          로그인 계정 <strong className='text-body text-ink-1'>{accountLabel}</strong>
        </span>
      </div>
      <ol className='mt-2'>
        <Row
          index={1}
          label='사업장'
          status={
            businessCount === null ? (
              <Skeleton className='h-5 w-16' />
            ) : businessCount === 0 ? (
              '등록 전'
            ) : (
              `${businessCount}곳 등록`
            )
          }
          done={businessCount !== null && businessCount > 0}
          current={step === 'business'}
        />
        {readiness.isError ? (
          <li className='flex flex-wrap items-center gap-3 border-t border-line py-3 text-body'>
            <span>{customerStateCopy('cell.read-failed', { subject: '준비 상태' }).title}</span>
            <Button
              type='button'
              variant='neutral'
              size='chip'
              onClick={() => void readiness.refetch()}
            >
              다시 시도
            </Button>
          </li>
        ) : (
          <>
            <Row
              index={2}
              label='이용권'
              status={pass === null ? <Skeleton className='h-5 w-20' /> : pass.status}
              done={pass?.done ?? false}
              current={step === 'pass'}
            >
              {pass?.expiresOn ? (
                <span>
                  <span className='text-ink-3'>만료일</span>{' '}
                  <span className='tabular-nums'>{pass.expiresOn}</span>
                </span>
              ) : null}
              {pass?.fact ? <span className='text-ink-2'>{pass.fact}</span> : null}
              {pass !== null && !pass.done && operatorPhone !== null ? (
                <span>
                  <span className='text-ink-3'>문의</span>{' '}
                  <a
                    href={`tel:${operatorPhone}`}
                    className='font-semibold text-brand-strong tabular-nums'
                  >
                    {operatorPhone}
                  </a>
                  {businessInfo.supportHours === null ? null : (
                    <span className='text-ink-3'> {businessInfo.supportHours}</span>
                  )}
                </span>
              ) : null}
              {pass !== null && !pass.done ? (
                <ContactPhoneRow scope={scope} canWrite={canWrite} />
              ) : null}
            </Row>
            <Row
              index={3}
              label='크롬 확장'
              status={extension === null ? <Skeleton className='h-5 w-20' /> : extension.status}
              done={extension?.done ?? false}
              current={step === 'extension'}
            >
              {extension?.done ? null : (
                <ExtensionActions
                  storeUrl={EXTENSION_STORE_URL}
                  primary={step === 'pass' || step === 'extension'}
                />
              )}
            </Row>
          </>
        )}
      </ol>
    </section>
  );
}
