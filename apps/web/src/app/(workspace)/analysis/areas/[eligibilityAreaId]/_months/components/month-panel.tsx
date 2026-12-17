/**
 * @module 책임: 달마다 공고 수(막대, 위)와 낙찰 값 가운데(선, 아래)를 그리는 판을 그린다. 그림 밑에 같은 숫자의 숨은 표를 두어 낭독기가
 * 달마다 숫자를 읽는다(그림 팁은 키보드로 닿지 않는다).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { Card } from '@/shared/ui/card';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';

import {
  MONTH_BAR_PX,
  MONTH_LINE_PX,
  monthLayout,
  type MonthView,
  type MonthsView
} from '../utils/present-months';

function MonthPlot({
  months,
  width
}: {
  readonly months: readonly MonthView[];
  readonly width: number;
}) {
  const layout = monthLayout(months, width);
  return (
    <g aria-hidden='true'>
      <line
        x1={0}
        x2={layout.plotRight}
        y1={layout.barBottom}
        y2={layout.barBottom}
        className='stroke-line'
      />
      {layout.columns.map((column) => (
        <g key={column.month.month}>
          <rect
            x={column.x - column.width / 2}
            y={column.barTop}
            width={column.width}
            height={Math.max(0, layout.barBottom - column.barTop)}
            rx={2}
            className='fill-ink-2'
          />
          {column.showCount ? (
            <text
              x={column.x}
              y={column.barTop - 6}
              textAnchor='middle'
              className='fill-ink-1 text-label tabular-nums'
            >
              {column.month.countText}
            </text>
          ) : null}
          {column.showLabel ? (
            <text
              x={column.x}
              y={layout.barBottom + 18}
              textAnchor='middle'
              className='fill-ink-3 text-label'
            >
              {column.month.label}
            </text>
          ) : null}
        </g>
      ))}
      {layout.lineLevels.map((level) => (
        <g key={level.label}>
          <line
            x1={0}
            x2={layout.plotRight}
            y1={level.y}
            y2={level.y}
            className={level.label === '0' ? 'stroke-danger' : 'stroke-line'}
          />
          <text
            x={layout.plotRight + 8}
            y={level.y + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {level.label}
          </text>
        </g>
      ))}
      {layout.segments.map((segment) => (
        <polyline
          key={segment[0]?.x ?? 0}
          points={segment.map((point) => `${point.x},${point.y}`).join(' ')}
          fill='none'
          className='stroke-ink-1'
          strokeWidth={1.5}
        />
      ))}
      {layout.columns.map((column) =>
        column.lineY === null ? null : (
          <circle
            key={column.month.month}
            cx={column.x}
            cy={column.lineY}
            r={3}
            className='fill-panel stroke-ink-1'
            strokeWidth={1.5}
          />
        )
      )}
    </g>
  );
}

export function MonthPanel({ months }: { readonly months: MonthsView }) {
  if (months.kind === 'empty') return null;
  return (
    <Card variant='kit' className='gap-3 p-5'>
      <h3 className='text-label font-bold text-ink-1'>달마다 공고 수와 낙찰 값 가운데</h3>
      {months.kind === 'unread' ? (
        <p className='text-table text-ink-3'>
          {customerStateCopy('cell.read-failed', { subject: '그림' }).title}
        </p>
      ) : (
        <>
          <PlotLegend
            label='달마다 그림 범례'
            rows={[
              { id: 'count', swatch: 'bar', name: '공고 수', value: '' },
              { id: 'median', swatch: 'line', name: '낙찰 값 가운데 (하한선 위 %p)', value: '' }
            ]}
          />
          <PlotFrame
            height={MONTH_BAR_PX + MONTH_LINE_PX + 36}
            label='달마다 공고 수와 낙찰 값 가운데 그림'
          >
            {(width) => <MonthPlot months={months.months} width={width} />}
          </PlotFrame>
          <table className='sr-only'>
            <caption>달마다 공고 수와 낙찰 값 가운데</caption>
            <thead>
              <tr>
                <th scope='col'>달</th>
                <th scope='col'>공고</th>
                <th scope='col'>낙찰 값 가운데</th>
              </tr>
            </thead>
            <tbody>
              {months.months.map((month) => (
                <tr key={month.month}>
                  <th scope='row'>{month.label}</th>
                  <td>{month.countText}</td>
                  <td>{month.medianText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  );
}
