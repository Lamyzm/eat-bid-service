/**
 * @module 책임: 같은 시도의 다른 시군구 목록(지역 이름 | 공고 수, 둘째 줄 낙찰 값 가운데)을 그리고 줄마다 그 지역 상세로 잇는다. 지도 모양은
 * 그리지 않는다(12-14 결정 1). 다른 시도는 홈의 전국 현황판에서 본다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { buildAreaDetailRoute } from '@/routing/analysis';
import { NATIONAL_BOARD_PATH } from '@/routing/dashboard';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { formatCount } from '@/shared/lib/number-format';
import { Card } from '@/shared/ui/card';

import type { AreaReady } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/load-area';

const NOTE = 'py-2 text-table text-ink-3';

export function SiblingAreas({
  siblings,
  period
}: {
  readonly siblings: AreaReady['siblings'];
  readonly period: AnalysisPeriod;
}) {
  return (
    <Card variant='kit' className='gap-1 p-4'>
      <h3 className='flex items-baseline justify-between gap-2 text-label font-bold text-ink-1'>
        같은 시도 다른 지역
        {siblings.kind === 'rows' && siblings.sidoName !== null ? (
          <span className='text-table font-medium text-ink-3'>{siblings.sidoName}</span>
        ) : null}
      </h3>
      {siblings.kind === 'unread' ? (
        <p className={NOTE}>
          {customerStateCopy('cell.read-failed', { subject: '지역 목록' }).title}
        </p>
      ) : siblings.rows.length === 0 ? (
        <p className={NOTE}>같은 시도에 다른 지역이 없어요</p>
      ) : (
        <ul>
          {siblings.rows.map((row) => (
            <li key={row.id} className='border-t border-line first:border-t-0'>
              <Link
                href={buildAreaDetailRoute({ areaId: row.id, period })}
                className='grid min-h-13 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-row py-1.5 outline-none hover:[&>span:first-child]:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
              >
                <span className='truncate text-table font-semibold text-ink-1'>{row.name}</span>
                <span className='text-end text-table font-medium text-ink-1 tabular-nums'>
                  공고 {formatCount(row.auctionCount)}
                </span>
                <span className='truncate text-table text-ink-3'>
                  낙찰 값 가운데 <AreaFigure figure={row.median} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className='mt-1 border-t border-line pt-3 text-table'>
        <Link
          href={NATIONAL_BOARD_PATH}
          className='font-semibold text-brand-strong hover:underline'
        >
          전국에서 다른 지역 보기 ›
        </Link>
      </p>
    </Card>
  );
}
