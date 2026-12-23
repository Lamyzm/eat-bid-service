/** @module 책임: `새 결과 N건` 표지와, 자리가 좁은 달력에서 새 결과가 있는 날을 가리키는 점이다. 표지는 글줄 높이 안에 들어가 나타나고 사라져도 아래가 움직이지 않는다. */
import { FlowText } from '@/shared/ui/flow-number';

import { newCountText, type NewCount } from '../utils/new-results';
import './new-badge.css';

/** `news`가 없으면 줄 하나에 붙는 `새 결과`다. */
export function NewBadge({ news = { count: null } }: { readonly news?: NewCount }) {
  return (
    <span
      data-slot='new-badge'
      className='-my-px ml-2 inline-block rounded-chip bg-brand-strong px-2 align-top text-table leading-5 font-bold tracking-normal text-panel tabular-nums'
    >
      <FlowText>{newCountText(news)}</FlowText>
    </span>
  );
}

/** 점의 뜻은 달력 위의 `새 결과 N건`이 말한다. `slot`은 달력 칸의 폭에 따라 어느 줄의 점을 보일지 css가 고르는 이름이라, 보이는 방식(display)을 여기서 정하지 않는다. */
export function NewDot({ slot }: { readonly slot?: string }) {
  return (
    <span aria-hidden data-slot={slot} className='size-2 shrink-0 rounded-full bg-brand-strong' />
  );
}
