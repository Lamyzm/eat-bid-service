/**
 * @module 책임: 내 계정 맨 앞의 준비 순서 판 — 세 줄(사업장·이용권·크롬 확장)의 번호·체크, 상태 값, 줄마다 행동 하나와 지금 줄 표시, 이용권이
 * 없을 때 머리의 대기 그림을 그린다(PDR-0017 결정 2·3·5·6, onboarding spec §1.2, #1065, 이용권 대기 #317). 이용권·확장 줄은 준비 상태 조회 하나에서 오고, 그 조회가 실패해도
 * 사업장 줄은 사업장 목록에서 따로 선다.
 */
'use client';

import { ART_SOURCES, customerStateCopy } from '@eatbid/state-words';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { cn } from '@/shared/lib/cn';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { ExtensionActions } from '@/app/(workspace)/account/_extension/components/extension-actions';
import {
  currentStep,
  extensionRow,
  passRow,
  type ReadinessStep
} from '@/app/(workspace)/account/_utils/readiness-view';
import { ContactPhoneRow } from './contact-phone-row';
import { OperatorContactLine } from './operator-contact-line';

/** 이용권이 없을 때 블록 머리에 서는 그림이다(상태 사전 그림 열쇠 `pass-waiting`, 10-next-batch §10.2). 꾸밈이라 낭독하지 않는다. */
const PASS_WAITING_ART = ART_SOURCES['pass-waiting']?.emoji ?? null;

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
  action,
  children
}: {
  readonly index: number;
  readonly label: string;
  readonly status: ReactNode;
  readonly done: boolean;
  readonly current: boolean;
  /** 줄의 행동 하나다. 판이 넓으면 줄 오른쪽 끝, 좁으면 상태 아래에 선다(와이어 내 계정 A안). */
  readonly action?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <li
      aria-current={current ? 'step' : undefined}
      className='account-step grid grid-cols-[1.75rem_4.5rem_minmax(0,1fr)] items-start gap-x-2.5 gap-y-2 border-t border-line py-3 first:border-t-0'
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
      {action === undefined || action === null ? null : (
        <div className='account-step-action col-start-3'>{action}</div>
      )}
    </li>
  );
}

export function ReadinessPanel({
  scope,
  businessCount,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  /** 사업장 목록을 아직 못 읽었으면 null이다. 사업장 줄은 이 값에서 서고 준비 상태 조회와 묶이지 않는다. */
  readonly businessCount: number | null;
  readonly canWrite: boolean;
}) {
  const readiness = useQuery(accountQueries.readiness(scope));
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

  return (
    <section aria-labelledby='readiness-title' className='rounded-panel bg-panel p-5'>
      {/* 그림은 늘 같은 높이(28) 자리를 잡아 이용권 답이 늦게 와도 아래 줄이 밀리지 않는다. 로그인 계정은 화면 머리가 보인다(#317). */}
      <div className='flex h-7 items-center gap-2'>
        <h2 id='readiness-title' className='text-body font-bold'>
          준비 순서
        </h2>
        {readiness.data?.pass.state === 'none' && PASS_WAITING_ART !== null ? (
          <span aria-hidden className='text-title leading-none'>
            {PASS_WAITING_ART}
          </span>
        ) : null}
        <Link
          href={{ pathname: '/help', hash: 'eatbid-setup' }}
          className='ms-auto text-label font-semibold text-ink-3 hover:text-ink-1'
        >
          도움말
        </Link>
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
              status={
                pass === null ? (
                  <Skeleton className='h-5 w-20' />
                ) : (
                  // 만료일은 상태와 한 줄에 둔다(와이어 `이용 중 · 만료일`). 판이 넓으면 오른쪽 이용권 판이 말하므로 접는다.
                  <span className='flex flex-wrap items-baseline gap-x-3'>
                    <span>{pass.status}</span>
                    {pass.expiresOn ? (
                      <span className='account-pass-extra text-label'>
                        <span className='text-ink-3'>만료일</span>{' '}
                        <span className='tabular-nums'>{pass.expiresOn}</span>
                      </span>
                    ) : null}
                  </span>
                )
              }
              done={pass?.done ?? false}
              current={step === 'pass'}
            >
              {/* 만료일·사실·연장 길·문의는 넓은 화면에서 오른쪽 이용권 판이 같은 말을 하므로 그 판이 설 때 이 줄에서는 접는다. 상태와
                  연락받을 번호(할 일)만 남는다(account-screen.css). */}
              {pass?.fact ? (
                <span className='account-pass-extra text-ink-2'>{pass.fact}</span>
              ) : null}
              {/* 연장 길과 문의는 한 줄이다. 연장할 길(이용 중·만료)과 처음 받을 길(없음) 모두 문의가 행동이다 — 이용 중이라고 문의를
                  빼면 연장 말만 남은 막다른 줄이 된다. */}
              {pass !== null && (!pass.done || pass.renewal !== null) ? (
                <span className='account-pass-extra flex flex-wrap items-baseline gap-x-3'>
                  {pass.renewal ? <span className='text-ink-2'>{pass.renewal}</span> : null}
                  <OperatorContactLine scope={scope} />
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
              action={
                extension?.done ? null : (
                  <ExtensionActions
                    storeUrl={EXTENSION_STORE_URL}
                    primary={step === 'pass' || step === 'extension'}
                  />
                )
              }
            />
          </>
        )}
      </ol>
    </section>
  );
}
