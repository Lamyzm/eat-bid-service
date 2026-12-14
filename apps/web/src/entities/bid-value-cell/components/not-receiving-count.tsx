/**
 * @module 책임: 한 줄에서 값을 받지 않는 사업장들을 `값 안 받는 곳 N곳` 한 마디로 접고, 사업장마다의 까닭은 팁·숨은 글로만 읽히게 한다.
 */
import { cn } from '@/shared/lib/cn';

import { notReceivingLabel } from '../utils/present-bid-value';
import { ReasonTip } from './reason-tip';

export interface NotReceivingEntry {
  readonly name: string;
  readonly reason: string;
}

interface NotReceivingCountProps {
  readonly entries: readonly NotReceivingEntry[];
  readonly className?: string;
}

export function NotReceivingCount({ entries, className }: NotReceivingCountProps) {
  const label = notReceivingLabel(entries.length);
  if (label === null) return null;
  // 줄 높이가 정해져 있어 까닭을 줄에 늘어놓지 않는다(12-14 결정 3). 팁은 한 사업장에 한 줄이다.
  const reason = entries.map((entry) => `${entry.name}: ${entry.reason}`).join('\n');
  return (
    <ReasonTip
      reason={reason}
      className={cn('shrink-0 text-label font-normal whitespace-nowrap text-ink-3', className)}
    >
      {label}
    </ReasonTip>
  );
}
