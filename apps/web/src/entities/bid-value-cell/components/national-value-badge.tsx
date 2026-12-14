/**
 * @module 책임: 전국 규칙 값으로 물러선 칸의 `전국 값` 표지와 그 까닭(`넣은 기록 N건`·`이 품목 첫 공고`)을 놓는 자리 두 꼴로 그린다.
 */
import { Badge } from '@/shared/ui/badge';

import type { NationalValueView } from '../utils/present-bid-value';
import { ReasonTip } from './reason-tip';

interface NationalValueBadgeProps {
  readonly national: NationalValueView;
  /** 줄 안에서는 까닭을 팁·숨은 글로 접고(`tip`), 큰 값 아래에서는 표지 곁에 글로 펼친다(`line`, 12-14 결정 2). */
  readonly reasonAs?: 'tip' | 'line';
}

export function NationalValueBadge({ national, reasonAs = 'tip' }: NationalValueBadgeProps) {
  const badge = (
    <Badge variant='kit' className='shrink-0'>
      {national.label}
    </Badge>
  );
  if (national.reason === null) return badge;
  if (reasonAs === 'line') {
    return (
      <span className='inline-flex items-center gap-1.5 text-table text-ink-3'>
        {badge}
        {national.reason}
      </span>
    );
  }
  return (
    <ReasonTip reason={national.reason} className='inline-flex shrink-0'>
      {badge}
    </ReasonTip>
  );
}
