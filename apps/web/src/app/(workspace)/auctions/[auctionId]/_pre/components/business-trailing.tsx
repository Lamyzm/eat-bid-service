/**
 * @module 책임: 사업장 고르기 줄 오른쪽 자리(값 % 글 또는 `지역 미정` 표지)를 그린다. 고르기 칸은 단추 안이라 팁·링크 없이 글과 표지만 둔다.
 */
import { CUSTOMER_STATES } from '@eatbid/state-words';

import { Badge } from '@/shared/ui/badge';

import type { RailBusiness } from '../utils/value-rail-view';

const AREA_UNSET = '지역 미정';

export function BusinessTrailing({ business }: { readonly business: RailBusiness }) {
  const cell = business.cell;
  if (cell.kind === 'value')
    return (
      <span className='shrink-0 font-semibold text-brand-strong tabular-nums'>
        {cell.number}
        {cell.unit}
      </span>
    );
  if (cell.kind === 'not-receiving')
    return (
      <Badge variant='kit' title={String(CUSTOMER_STATES['value.area-unset'].title)}>
        {AREA_UNSET}
      </Badge>
    );
  return (
    <span aria-hidden='true' className='shrink-0 text-ink-3'>
      –
    </span>
  );
}
