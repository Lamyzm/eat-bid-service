/**
 * @module 책임: 운영자가 둘러보는 업체의 다시 계산한 성적 칸(#444, #1041)을 갈래마다 그린다 — 계산하기, 계산 중, 실패, 읽지 못함, 셀 공고
 * 없음, 고른 기간을 아직 계산하지 않음, 성적. 성적이 아닌 갈래는 운영 자리라 업체에 보여 줄 때 칸째 빠진다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { ReadFailure } from '@/shared/ui/empty-state';

import type { CheckRangeView } from '../utils/check-range';
import type { FirmCheck } from '../utils/present-check';
import { hiddenWhilePresenting } from '../utils/presenting';
import { CheckButton, RefreshButton } from './check-actions';
import { CheckAnnouncer } from './check-announcer';
import { CheckCardView } from './check-card';
import { CheckRangeArea } from './check-range-picker';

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
    case 'gap':
      return `${PERIOD_YEARS[check.period]} 성적은 아직 계산하지 않았어요.`;
    case 'scored':
      return '다시 계산한 성적이 나왔어요.';
  }
}

/** 기간이 바뀌면 기간 고르기를 새로 그린다 — 직접 고르기를 열어 둔 상태가 다음 기간으로 넘어가지 않게 한다. */
function rangeKey(range: CheckRangeView): string {
  return `${range.range.from}-${range.range.to}`;
}

const PERIOD_YEARS = { 12: '1년', 24: '2년', 36: '3년' } as const;

const EMPTY_TEXT = {
  'not-published': '성적을 정리하는 중이에요.',
  'no-auctions': '지난 12달 동안 넣은 공고가 없어요.',
  'no-value': '이 기간에는 계산된 값이 없어요.'
} as const;

/** 기간을 보내지 않는다 — 서버가 그 업체에 골라 둔 기간을 잇는다(1년을 보다 눌러도 3년이 1년으로 줄지 않는다). */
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

function Body({
  check,
  range,
  customRange
}: {
  readonly check: FirmCheck;
  readonly range: CheckRangeView;
  readonly customRange: ReactNode;
}) {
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
    case 'gap':
      return (
        <>
          <Head />
          <CheckRangeArea key={rangeKey(range)} range={range} customRange={customRange}>
            <div className='flex flex-wrap items-center gap-3'>
              <Status>{text}</Status>
              {check.businessNumber === null ? null : (
                <CheckButton
                  businessNumber={check.businessNumber}
                  replaceTargetId={check.targetId}
                  periodMonths={check.period}
                >
                  {`${PERIOD_YEARS[check.period]} 성적 계산하기`}
                </CheckButton>
              )}
            </div>
          </CheckRangeArea>
        </>
      );
    case 'scored':
      return (
        <>
          <Head sub={check.card.periodText} action={<Recalculate check={check} />} />
          <CheckRangeArea key={rangeKey(range)} range={range} customRange={customRange}>
            <CheckCardView card={check.card} />
          </CheckRangeArea>
        </>
      );
  }
}

export function CheckPanel({
  check,
  range,
  customRange
}: {
  readonly check: FirmCheck;
  readonly range: CheckRangeView;
  /** 직접 고르기를 열면 보이는 폼이다. 조회하기가 가는 주소를 화면이 정해 그린다. */
  readonly customRange: ReactNode;
}) {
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
      <Body check={check} range={range} customRange={customRange} />
    </section>
  );
}
