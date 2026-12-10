/**
 * @module 책임: 운영자가 둘러보는 업체의 다시 계산한 성적 칸(#444)을 갈래마다 그린다 — 계산하기, 계산 중, 실패, 읽지 못함, 셀 공고 없음,
 * 성적. 성적이 아닌 갈래는 운영 자리라 업체에 보여 줄 때 칸째 빠진다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { ReadFailure } from '@/shared/ui/empty-state';

import { hiddenWhilePresenting } from '@/app/(workspace)/review/_firm/utils/presenting';
import type { FirmCheck } from '../utils/present-check';
import { CheckButton, RefreshButton } from './check-actions';
import { CheckCardView } from './check-card';

const TITLE_ID = 'firm-check-title';

function Head({ sub, action }: { readonly sub?: string; readonly action?: ReactNode }) {
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
      <h2 id={TITLE_ID} className='text-title font-bold'>
        다시 계산한 성적
      </h2>
      {sub === undefined ? null : <span className='text-label text-ink-2 tabular-nums'>{sub}</span>}
      {action === undefined ? null : (
        <span className={cn('ms-auto', hiddenWhilePresenting)}>{action}</span>
      )}
    </div>
  );
}

function Status({ children }: { readonly children: ReactNode }) {
  return <p className='text-body text-ink-2'>{children}</p>;
}

function Body({ check }: { readonly check: FirmCheck }) {
  switch (check.kind) {
    case 'unavailable':
    case 'score-unavailable':
      return (
        <>
          <Head />
          <ReadFailure subject='다시 계산한 성적' />
        </>
      );
    case 'no-number':
      return (
        <>
          <Head />
          <Status>사업자번호가 없어 계산할 수 없어요.</Status>
        </>
      );
    case 'not-checked':
      return (
        <>
          <Head
            action={<CheckButton businessNumber={check.businessNumber}>계산하기</CheckButton>}
          />
          <Status>아직 계산하지 않았어요.</Status>
        </>
      );
    case 'waiting':
      return (
        <>
          <Head action={<RefreshButton />} />
          <div
            role='status'
            data-slot='check-waiting'
            className='flex flex-wrap items-center gap-3'
          >
            <span className='inline-flex h-8 items-center rounded-full bg-brand-weak px-3 text-label font-bold text-brand-strong'>
              계산 중
            </span>
            <Status>
              {check.startedText === null
                ? '곧 계산을 시작해요.'
                : `${check.startedText}에 계산을 시작했어요.`}
            </Status>
          </div>
        </>
      );
    case 'failed':
      return (
        <>
          <Head
            action={
              check.businessNumber === null ? undefined : (
                <CheckButton businessNumber={check.businessNumber} replaceTargetId={check.targetId}>
                  다시 계산
                </CheckButton>
              )
            }
          />
          <Status>계산하지 못했어요.</Status>
        </>
      );
    case 'empty':
      return (
        <>
          <Head />
          <Status>지난 12달 동안 다시 넣어 볼 공고가 없었어요.</Status>
        </>
      );
    case 'scored':
      return (
        <>
          <Head
            sub={check.card.periodText}
            action={
              check.businessNumber === null ? undefined : (
                <CheckButton businessNumber={check.businessNumber} replaceTargetId={check.targetId}>
                  다시 계산
                </CheckButton>
              )
            }
          />
          <CheckCardView card={check.card} />
        </>
      );
  }
}

export function CheckPanel({ check }: { readonly check: FirmCheck }) {
  return (
    <section
      aria-labelledby={TITLE_ID}
      data-slot='firm-check'
      data-check={check.kind}
      className={cn(
        'grid gap-5 rounded-panel bg-card px-7 py-6',
        check.kind !== 'scored' && hiddenWhilePresenting
      )}
    >
      <Body check={check} />
    </section>
  );
}
