/** @module 책임: 소식 한 갈래의 건수를 그림과 읽어 줄 글로 바꾼다. 수집이 늦어 아직 읽지 못한 갈래는 0건 대신 `–`로 쓴다. */
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { formatCount } from '@/shared/lib/number-format';
import { FlowNumber } from '@/shared/ui/flow-number';

import { isUnread, type NewsKind } from '../utils/news';

interface NewsNumberInput {
  readonly kind: NewsKind;
  readonly count: number;
  /** 수집이 늦은 갈래다. */
  readonly late: readonly IntakeLane[];
}

export function newsNumberText({ kind, count, late }: NewsNumberInput): string {
  return isUnread(count, kind, late) ? '아직 없어요' : formatCount(count);
}

export function NewsNumber({
  kind,
  count,
  late,
  className
}: NewsNumberInput & { readonly className?: string }) {
  if (isUnread(count, kind, late)) return <span className={className}>–</span>;
  return <FlowNumber value={count} kind={{ kind: 'count', unit: '' }} className={className} />;
}
