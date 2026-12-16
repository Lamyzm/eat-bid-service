/**
 * @module 책임: 그때 보인 eatbid 값 칸 — 파랑 값과 `같게 넣음`·`다르게 ±N%p`, 값이 없으면 `–`와 마우스·낭독 까닭 — 을 그린다.
 */
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { ThenValueView } from '../utils/present-ledger-row';

export function ThenValue({ view }: { readonly view: ThenValueView }) {
  if (view.kind === 'none')
    return (
      // 까닭이 여럿이고 줄 높이가 40으로 고정이라 줄에는 `–`만 두고 까닭은 팁과 숨은 글로 둔다(core9 결정 3).
      <Tooltip>
        <TooltipTrigger render={<span />} className='cursor-default font-normal text-ink-3'>
          –<span className='sr-only'> {view.reason}</span>
        </TooltipTrigger>
        <TooltipContent variant='kit'>{view.reason}</TooltipContent>
      </Tooltip>
    );
  return (
    <span className='flex min-w-0 items-baseline gap-1.5 tabular-nums'>
      <b className='font-semibold text-brand-strong'>{view.rate}</b>
      {view.compare === null ? null : (
        <span className='truncate text-ink-2'>{view.compare}</span>
      )}
    </span>
  );
}
