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
import { CheckAnnouncer } from './check-announcer';
import { CheckCardView } from './check-card';

const TITLE_ID = 'firm-check-title';

function Head({ sub, action }: { readonly sub?: string; readonly action?: ReactNode }) {
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
      <h2 id={TITLE_ID} tabIndex={-1} className='text-title font-bold outline-none'>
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

/** 갈래마다의 상태 문장이다. 화면 글과 live 영역이 같은 문장을 쓴다. */
function statusText(check: FirmCheck): string {
  switch (check.kind) {
    case 'unavailable':
    case 'score-unavailable':
      return '다시 계산한 성적을 불러오지 못했어요.';
    case 'no-number':
      return '사업자번호가 없어 계산할 수 없어요.';
    case 'not-checked':
      return '아직 계산한 적이 없어요.';
    case 'waiting':
      return check.startedText === null
        ? '곧 계산을 시작해요.'
        : `${check.startedText}에 계산을 시작했어요.`;
    case 'failed':
      return check.businessNumber === null
        ? '계산하지 못했어요. 사업자번호가 없어 다시 계산할 수 없어요.'
        : '계산하지 못했어요.';
    case 'empty':
      return EMPTY_TEXT[check.reason];
    case 'scored':
      return '다시 계산한 성적이 나왔어요.';
  }
}

const EMPTY_TEXT = {
  'not-published': '성적을 정리하는 중이에요.',
  'no-auctions': '지난 12달 동안 넣은 공고가 없어요.',
  'no-value': 'eatbid 값이 나온 달이 없어요.'
} as const;

function Recalculate({
  check
}: {
  readonly check: { readonly targetId: string; readonly businessNumber: string | null };
}) {
  return check.businessNumber === null ? undefined : (
    <CheckButton businessNumber={check.businessNumber} replaceTargetId={check.targetId}>
      다시 계산하기
    </CheckButton>
  );
}

function Body({ check }: { readonly check: FirmCheck }) {
  const text = statusText(check);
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
          <Status>{text}</Status>
        </>
      );
    case 'not-checked':
      return (
        <>
          <Head
            action={<CheckButton businessNumber={check.businessNumber}>계산하기</CheckButton>}
          />
          <Status>{text}</Status>
        </>
      );
    case 'waiting':
      return (
        <>
          <Head action={<RefreshButton />} />
          <div data-slot='check-waiting' className='flex flex-wrap items-center gap-3'>
            <span className='inline-flex h-8 items-center rounded-full bg-brand-weak px-3 text-label font-bold text-brand-strong'>
              계산 중
            </span>
            <Status>{text}</Status>
          </div>
        </>
      );
    case 'failed':
      return (
        <>
          <Head action={<Recalculate check={check} />} />
          <Status>{text}</Status>
        </>
      );
    case 'empty':
      return (
        <>
          <Head
            action={
              check.reason === 'not-published' ? (
                <RefreshButton />
              ) : check.reason === 'no-value' ? (
                <Recalculate check={check} />
              ) : undefined
            }
          />
          <Status>{text}</Status>
        </>
      );
    case 'scored':
      return (
        <>
          <Head sub={check.card.periodText} action={<Recalculate check={check} />} />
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
      <CheckAnnouncer kind={check.kind} message={statusText(check)} headingId={TITLE_ID} />
      <Body check={check} />
    </section>
  );
}
