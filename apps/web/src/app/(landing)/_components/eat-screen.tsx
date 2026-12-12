/**
 * @module 책임: 랜딩 그림 속 eaT 화면(입찰공고 목록·공고 상세와 입찰금액 칸)을 흉내 낸다. eaT의 실제 생김새를 베끼지 않고, 사장님이
 * 매일 보는 자리(공고 표·입찰금액 칸·입찰 단추)만 같은 순서로 세운다.
 */
import { cn } from '@/shared/lib/cn';

import { EAT_LIST_ROWS, OPEN_AUCTION } from '../_utils/landing-example';

const CELL = 'border border-line px-2.5 py-1.5 text-left whitespace-nowrap';
const HEAD = cn(CELL, 'bg-press font-semibold text-ink-2');

export type EatView = 'list' | 'detail' | 'filled' | 'bid';

export function EatScreen({
  view,
  animateDrop = false
}: {
  readonly view: EatView;
  /** 금액이 칸으로 떨어지는 움직임을 켠다. 사용 방법 3단계 그림 하나만 켠다. */
  readonly animateDrop?: boolean;
}) {
  return (
    <div className='flex min-w-0 flex-1 flex-col border-e border-line'>
      <div className='flex h-9 shrink-0 items-center gap-4 bg-ink-1 px-4 font-extrabold text-panel'>
        eaT
        <span className='font-medium opacity-85'>입찰공고</span>
        <span className='font-medium opacity-85'>입찰참가</span>
        <span className='font-medium opacity-85'>개찰결과</span>
      </div>
      <div className='flex flex-1 flex-col gap-3 bg-panel px-4.5 py-4'>
        {view === 'list' ? <EatList /> : <EatDetail view={view} animateDrop={animateDrop} />}
      </div>
    </div>
  );
}

function EatList() {
  return (
    <>
      <p className='text-body font-bold'>입찰공고 목록</p>
      <table className='w-full border-collapse'>
        <tbody>
          <tr>
            <th className={HEAD}>공고명</th>
            <th className={cn(HEAD, 'w-30')}>입찰마감</th>
          </tr>
          {EAT_LIST_ROWS.map((row, index) => (
            <tr key={row.title} className={index === 0 ? 'bg-brand-weak font-bold' : undefined}>
              <td className={CELL}>{row.title}</td>
              <td className={cn(CELL, 'tabular-nums')}>{row.deadline}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function EatDetail({
  view,
  animateDrop
}: {
  readonly view: Exclude<EatView, 'list'>;
  readonly animateDrop: boolean;
}) {
  const filled = view !== 'detail';
  return (
    <>
      <p className='text-body font-bold'>{OPEN_AUCTION.title}</p>
      <table className='w-full border-collapse'>
        <tbody>
          <tr>
            <th className={cn(HEAD, 'w-24')}>수요기관</th>
            <td className={CELL}>{OPEN_AUCTION.organization}</td>
          </tr>
          <tr>
            <th className={HEAD}>기초금액</th>
            <td className={cn(CELL, 'tabular-nums')}>{OPEN_AUCTION.baseAmount}</td>
          </tr>
          <tr>
            <th className={HEAD}>낙찰하한율</th>
            <td className={cn(CELL, 'tabular-nums')}>{OPEN_AUCTION.floorRate}</td>
          </tr>
          <tr>
            <th className={HEAD}>입찰마감</th>
            <td className={cn(CELL, 'tabular-nums')}>{OPEN_AUCTION.deadline}</td>
          </tr>
        </tbody>
      </table>
      <div className='flex items-center gap-2 font-semibold text-ink-2'>
        <span>입찰금액</span>
        <span className='inline-flex h-7.5 w-38 items-center justify-end overflow-clip rounded-chip border-2 border-brand bg-brand-weak px-2.5 text-ink-1 tabular-nums'>
          {/* 3단계 그림에서는 이 글자가 스크롤에 맞춰 칸으로 떨어진다(landing.css). 스크롤 타임라인이 없는 브라우저에서는 처음부터 들어가 있다. */}
          <span
            data-landing-drop={animateDrop ? '' : undefined}
            className={cn('inline-block', !filled && 'opacity-0')}
          >
            {OPEN_AUCTION.fieldDigits}
          </span>
        </span>
        <span>원</span>
      </div>
      <div className='flex justify-end'>
        <span
          className={cn(
            'rounded-chip border px-6.5 py-1.5 font-bold',
            view === 'bid'
              ? 'border-brand text-brand-strong ring-4 ring-brand/25'
              : 'border-ink-2 text-ink-2'
          )}
        >
          입찰
        </span>
      </div>
    </>
  );
}
