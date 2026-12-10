/**
 * @module 책임: 공고 상세 그림의 '값이 놓인 자리' — 하한선을 기준으로 낙찰 값·eatbid 값·내 값이 가로 한 축 위 어디에 놓였는지 점으로
 * 그린다. 위치는 예시 값 파일이 미리 계산해 둔 %를 그대로 쓴다.
 */
import { cn } from '@/shared/lib/cn';

import { CLOSED_AUCTION, PLACE_CHART } from '@/app/(landing)/_utils/landing-example';

const LABEL_COLUMN = 'w-24 shrink-0';

export function PlaceChart() {
  const floor = `${PLACE_CHART.floorAt}%`;
  return (
    <div className='grid gap-1'>
      <div className='flex'>
        <span className={LABEL_COLUMN} />
        <span className='relative h-5 flex-1 text-label font-semibold'>
          <span className='absolute start-0 hidden text-danger sm:inline' style={{ width: floor }}>
            하한미달
          </span>
          <span className='absolute ps-1.5 whitespace-nowrap text-ink-2' style={{ left: floor }}>
            하한선 {CLOSED_AUCTION.floorLine}
          </span>
        </span>
      </div>
      <div className='relative grid gap-1'>
        <span aria-hidden className='pointer-events-none absolute inset-y-0 start-24 end-0'>
          <i className='absolute inset-y-0 start-0 block bg-danger-weak' style={{ width: floor }} />
          <i className='absolute inset-y-0 block w-0.5 bg-danger' style={{ left: floor }} />
        </span>
        {PLACE_CHART.rows.map((row) => (
          <div key={row.key} className='flex min-h-11 items-center'>
            <span className={cn(LABEL_COLUMN, 'flex flex-col leading-tight font-semibold')}>
              <span className={row.key === 'ours' ? 'text-brand-strong' : 'text-ink-2'}>
                {row.label}
              </span>
              {row.firm === null ? null : (
                <span className='font-normal text-ink-3'>{row.firm}</span>
              )}
            </span>
            <span className='relative h-11 flex-1'>
              <i
                className={cn(
                  'absolute top-1/2 block size-3 -translate-x-1/2 -translate-y-1/2 rounded-full',
                  row.key === 'win' ? 'bg-ink-1' : row.key === 'ours' ? 'bg-brand' : 'bg-ink-3'
                )}
                style={{ left: `${row.at}%` }}
              />
              <b
                className={cn(
                  'absolute top-0 -translate-x-1/2 tabular-nums',
                  // 좁은 폭에서는 낙찰 값이 하한선에 가까워 가운데 맞춤 글자가 하한선 줄에 걸린다. 그때만 점 오른쪽에서 시작한다.
                  row.key === 'win' && 'max-sm:translate-x-0',
                  row.key === 'ours' && 'text-brand-strong'
                )}
                style={{ left: `${row.at}%` }}
              >
                {row.value}
              </b>
            </span>
          </div>
        ))}
      </div>
      <p className='text-end text-label text-ink-3'>기초금액 대비 %</p>
    </div>
  );
}
