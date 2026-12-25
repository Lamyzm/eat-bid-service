/** @module 책임: 한 공고에서 사업장마다 받은 값의 자리와 실제 하한선을 가로 축 하나에 그린다. */
import type { OperatorValueOrderNotice } from '@/api/operator';
import { cn } from '@/shared/lib/cn';

import { orderTone } from '../utils/present-value-orders';
import { valueAxisLayout } from '../utils/value-axis-layout';
import { ORDER_FILL } from './order-marks';

const LABEL_ROW_REM = 1.375;

/** 값과 순서는 바로 아래 표가 글로 모두 말한다. 표에 없는 하한선만 그림 이름에 싣는다. */
export function ValueAxis({ notice }: { readonly notice: OperatorValueOrderNotice }) {
  const { points, rowCount, floor } = valueAxisLayout(notice);
  return (
    <div
      role='img'
      aria-label={floor === null ? '받은 값의 자리' : `받은 값의 자리, ${floor.text}`}
      className='px-20 pb-4'
    >
      <div
        aria-hidden
        className='relative'
        style={{ height: `${4.5 + rowCount * LABEL_ROW_REM}rem` }}
      >
        <div className='absolute inset-x-0 top-11.5 h-0.5 bg-plot-axis' />
        {floor === null ? null : (
          <div
            className='absolute top-6 h-12 border-l-2 border-dashed border-ink-1'
            style={{ left: `${floor.left}%` }}
          >
            <span className='absolute -top-6 left-0 -translate-x-1/2 text-table font-bold whitespace-nowrap text-ink-1'>
              {floor.text}
            </span>
          </div>
        )}
        {points.map((point) => (
          <div key={point.businessId} className='absolute top-9' style={{ left: `${point.left}%` }}>
            <span
              className={cn(
                'absolute grid size-5.5 -translate-x-1/2 place-items-center rounded-full text-table font-extrabold ring-2 ring-surface tabular-nums',
                ORDER_FILL[orderTone(point.sequence)]
              )}
            >
              {point.sequence}
            </span>
            <span
              className='absolute -translate-x-1/2 text-table font-semibold whitespace-nowrap text-ink-1 tabular-nums'
              style={{ top: `${1.75 + point.row * LABEL_ROW_REM}rem` }}
            >
              {point.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
