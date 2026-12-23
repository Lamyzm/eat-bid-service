/** @module 책임: 소식 한 갈래의 건수를 그린다. 수집이 늦어 아직 읽지 못한 갈래는 0건 대신 `–`로 쓴다. */
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { FlowNumber } from '@/shared/ui/flow-number';

import { isUnread, type NewsKind } from '../utils/news';

export function NewsNumber({
  kind,
  count,
  late,
  className
}: {
  readonly kind: NewsKind;
  readonly count: number;
  /** 수집이 늦은 갈래다. */
  readonly late: readonly IntakeLane[];
  readonly className?: string;
}) {
  if (isUnread(count, kind, late)) return <span className={className}>–</span>;
  return <FlowNumber value={count} kind={{ kind: 'count', unit: '' }} className={className} />;
}
