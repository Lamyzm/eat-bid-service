/**
 * @module 책임: 랜딩 그림 속 eatbid 확장 창을 실제 사이드 패널과 같은 순서(사업장 이름 → 값 판 → 넣기·복사 → 계정 줄)로 그린다.
 * 창의 문구는 상태 사전(state-words.md)의 문장과 같아야 한다 — 그림에서 본 말과 설치 뒤 보는 말이 다르면 사장님이 다른 도구로 안다.
 */
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { BrandMark } from '@/shell/layout/brand-mark';

import { EXAMPLE_ACCOUNT, EXAMPLE_FIRM, OPEN_AUCTION } from '../_utils/landing-example';

/** 공고 상세 전(waiting) → 값이 뜸(value) → 금액 칸에 넣음(filled). */
export type PanelState = 'waiting' | 'value' | 'filled';

const CARD = 'rounded-panel bg-panel px-4 py-3.5';
const BUTTON =
  'flex h-11 items-center justify-center rounded-control px-3 font-bold whitespace-nowrap';

export function ExtensionPanel({
  state,
  withBar = true,
  className
}: {
  readonly state: PanelState;
  /** 창 머리(eatbid ✕)를 그린다. 브라우저 틀 없이 창만 보일 때는 끈다. */
  readonly withBar?: boolean;
  readonly className?: string;
}) {
  return (
    <div className={cn('flex w-72 shrink-0 flex-col bg-surface', className)}>
      {withBar ? (
        <div className='flex h-8.5 shrink-0 items-center justify-between border-b border-line bg-panel px-3 font-bold text-ink-2'>
          <span className='flex items-center gap-1.5'>
            <BrandMark className='size-4' />
            eatbid
          </span>
          <Icons.close className='size-4' />
        </div>
      ) : null}
      <div className='flex flex-1 flex-col gap-2.5 p-3.5'>
        <p className='text-title font-extrabold tracking-tight'>{EXAMPLE_FIRM}</p>
        {state === 'waiting' ? (
          <p className={cn(CARD, 'py-4.5 text-body font-bold')}>eaT 공고 상세를 열어 주세요</p>
        ) : (
          <>
            <div className={CARD}>
              {/* 값과 원 금액을 두 줄로 고정한다. 한 줄에 두면 글꼴이 늦게 들어올 때 줄이 꺾였다 펴지며 아래 칸이 밀린다(CLS). */}
              <p className='font-semibold text-ink-2'>eatbid 값 · 기초금액 대비</p>
              <p className='mt-0.5 flex flex-col'>
                <span className='text-value font-extrabold tracking-tight tabular-nums'>
                  {OPEN_AUCTION.valuePercent}
                </span>
                <span className='text-ink-2 tabular-nums'>{OPEN_AUCTION.valueWon}</span>
              </p>
            </div>
            {state === 'filled' ? <FilledCard /> : null}
            <div className='grid grid-cols-[minmax(0,1fr)_auto] gap-2'>
              <span className={cn(BUTTON, 'bg-brand text-on-brand')}>
                {state === 'filled'
                  ? `${EXAMPLE_FIRM} 다시 넣기`
                  : `${EXAMPLE_FIRM} 금액 칸에 넣기`}
              </span>
              <span className={cn(BUTTON, 'border border-line bg-panel')}>복사</span>
            </div>
          </>
        )}
        <p className='mt-auto flex justify-between border-t border-line pt-2.5 text-ink-3'>
          <span>{EXAMPLE_ACCOUNT}</span>
          <span>사이트에서 로그아웃</span>
        </p>
      </div>
    </div>
  );
}

function FilledCard() {
  return (
    <div className={cn(CARD, 'flex flex-col gap-1 py-3')}>
      <p className='flex items-center gap-1.5 font-bold'>
        <Icons.check className='size-4.5 text-brand' />
        금액 칸에 들어갔어요
      </p>
      <p className='flex items-baseline gap-2'>
        <span className='font-semibold text-ink-2'>eaT 칸</span>
        <span className='text-body font-extrabold tabular-nums'>{OPEN_AUCTION.valuePercent}</span>
        <span className='tabular-nums'>{OPEN_AUCTION.valueWon}</span>
      </p>
      <p className='self-start rounded-chip bg-brand-weak px-2 py-0.5 font-bold text-brand-strong'>
        eatbid 값과 같게 넣음
      </p>
    </div>
  );
}
