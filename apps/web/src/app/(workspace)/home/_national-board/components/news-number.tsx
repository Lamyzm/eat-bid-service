/** @module 책임: 소식 한 갈래의 건수를 그린다. 아직 읽지 못한 갈래는 0건 대신 `–`로 쓴다. */
import { isUnread, type IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { FlowNumber } from '@/shared/ui/flow-number';

import type { NewsKind } from '../utils/news';

export function NewsNumber({
  kind,
  count,
  unreadLanes,
  className
}: {
  readonly kind: NewsKind;
  readonly count: number;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
  readonly className?: string;
}) {
  if (isUnread(count, kind, unreadLanes)) return <span className={className}>–</span>;
  return <FlowNumber value={count} kind={{ kind: 'count', unit: '' }} className={className} />;
}
