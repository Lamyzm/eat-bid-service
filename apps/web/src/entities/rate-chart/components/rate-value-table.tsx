/**
 * @module 책임: 투찰률 그래프의 점과 달 숫자를 접힌 `값 표`로 다시 낸다. 마우스 없이도(키보드·화면 낭독기) 점마다 값을 읽게 하는 자리다.
 */
import { Icons } from '@/shared/ui/icons';

import type { RateChartView } from '../utils/present-rate-chart';
import { monthValueRows, valueRows } from '../utils/rate-text';

const HEAD = 'h-9 px-3.5 text-left text-label font-semibold text-ink-2 whitespace-nowrap';
const CELL = 'h-9 px-3.5 text-label whitespace-nowrap border-t border-line';
const NUM = `${CELL} text-right tabular-nums`;

function NoticeTable({
  view,
  caption
}: {
  readonly view: RateChartView;
  readonly caption: string;
}) {
  const onlyMine = view.form === 'month-averages';
  const rows = valueRows(view.months, onlyMine);
  return (
    <table className='mt-1 min-w-160 border-collapse'>
      <caption className='py-1 text-left text-label font-semibold text-ink-1'>{caption}</caption>
      <thead>
        <tr>
          <th scope='col' className={HEAD}>
            개찰일
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            하한선
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            낙찰 투찰률
          </th>
          {view.showMine ? (
            <>
              <th scope='col' className={`${HEAD} text-right`}>
                내가 넣은 값
              </th>
              <th scope='col' className={HEAD}>
                상태
              </th>
            </>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope='row' className={`${CELL} text-left font-medium text-ink-1`}>
              {row.day}
            </th>
            <td className={NUM}>{row.floor}</td>
            <td className={NUM}>{row.winning}</td>
            {view.showMine ? (
              <>
                <td className={NUM}>{row.mine}</td>
                <td className={`${CELL} ${row.below ? 'font-bold text-danger' : 'text-ink-1'}`}>
                  {row.status}
                </td>
              </>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MonthTable({ view }: { readonly view: RateChartView }) {
  const rows = monthValueRows(view.months);
  const noticeLabel = view.rows.find((row) => row.key === 'notices')?.label ?? '공고';
  return (
    <table className='mt-1 min-w-160 border-collapse'>
      <caption className='py-1 text-left text-label font-semibold text-ink-1'>달마다</caption>
      <thead>
        <tr>
          <th scope='col' className={HEAD}>
            달
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            {noticeLabel}
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            낙찰 투찰률 평균
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            하한선 범위
          </th>
          <th scope='col' className={`${HEAD} text-right`}>
            하한선 평균
          </th>
          {view.showMine ? (
            <>
              <th scope='col' className={`${HEAD} text-right`}>
                넣은 공고
              </th>
              <th scope='col' className={`${HEAD} text-right`}>
                내가 넣은 값 평균
              </th>
              <th scope='col' className={`${HEAD} text-right`}>
                하한미달
              </th>
            </>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope='row' className={`${CELL} text-left font-medium text-ink-1`}>
              {row.month}
            </th>
            <td className={NUM}>{row.notices}</td>
            <td className={NUM}>{row.winning}</td>
            <td className={NUM}>{row.floorRange}</td>
            <td className={NUM}>{row.floorAverage}</td>
            {view.showMine ? (
              <>
                <td className={NUM}>{row.submitted}</td>
                <td className={NUM}>{row.mineAverage}</td>
                <td className={NUM}>{row.below}</td>
              </>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 접힌 채로 둔다. 그림이 먼저 읽히고 값은 필요할 때 연다. */
export function RateValueTable({ view }: { readonly view: RateChartView }) {
  return (
    <details className='group mt-1'>
      <summary className='inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-chip pr-2 pl-1 text-label font-semibold text-ink-2 hover:bg-press [&::-webkit-details-marker]:hidden'>
        <Icons.chevronRight
          aria-hidden
          className='size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none'
        />
        값 표
      </summary>
      <div className='overflow-x-auto'>
        {view.form === 'month-averages' ? <MonthTable view={view} /> : null}
        {view.form === 'month-averages' && !view.showMine ? null : (
          <NoticeTable
            view={view}
            caption={view.form === 'month-averages' ? '넣은 공고 하나마다' : '공고 하나마다'}
          />
        )}
      </div>
    </details>
  );
}
