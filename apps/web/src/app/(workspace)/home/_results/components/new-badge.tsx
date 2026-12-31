/** @module 책임: 새 결과를 가리키는 두 모습 — 기본 칸의 `새 결과 N건` 표지와, 펼친 달력·공고 줄의 파란 점 — 이다. 표지의 자리는 부르는 칸이 정한다. */
import { FlowText } from '@/shared/ui/flow-number';

import { newCountText, type NewCount } from '../utils/new-results';
import './new-badge.css';

export function NewBadge({ news }: { readonly news: NewCount }) {
  return (
    <span
      data-slot='new-badge'
      className='flex h-7 items-center rounded-chip bg-panel px-2.5 text-table font-bold whitespace-nowrap text-brand-strong tabular-nums'
    >
      <FlowText>{newCountText(news)}</FlowText>
    </span>
  );
}

/** 달력 칸의 점이다. 단추 이름이 `새 결과 N건`을 말한다. `slot`은 칸의 폭에 따라 어느 줄의 점을 보일지 css가 고르는 이름이라, 보이는 방식(display)을 여기서 정하지 않는다. */
export function NewDot({ slot }: { readonly slot?: string }) {
  return (
    <span aria-hidden data-slot={slot} className='size-2 shrink-0 rounded-full bg-brand-strong' />
  );
}

/** 공고 이름 옆의 점이다. 읽기 도구에는 `새 결과`라고 읽힌다. */
export function NewMark() {
  return (
    <span title='새 결과' className='inline-flex shrink-0'>
      <NewDot />
      <span className='sr-only'>새 결과</span>
    </span>
  );
}
