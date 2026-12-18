/**
 * @module 책임: 결과 `내 공고`의 개찰 달 칩(최근 넉 달과 고른 달)을 주소 탭으로 그린다. 달마다 다른 장부를 읽으므로 탭은 링크다.
 */
import { LinkTabs } from '@/shared/ui/link-tabs';

import { monthHref } from '@/app/(workspace)/results/_utils/results-search';

import type { MonthTabView } from '../utils/present-mine-head';

export function MonthTabs({
  months,
  businessIds
}: {
  readonly months: readonly MonthTabView[];
  readonly businessIds: readonly string[];
}) {
  const latest = months.at(-1)?.month ?? '';
  return (
    <LinkTabs
      label='개찰 달'
      size='sm'
      className='min-w-0'
      items={months.map((month) => ({
        href: monthHref(month.month, latest, businessIds),
        label: month.label,
        current: month.current
      }))}
    />
  );
}
