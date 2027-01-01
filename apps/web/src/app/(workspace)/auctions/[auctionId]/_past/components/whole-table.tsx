/** @module 책임: 전체 기간 그림 아래의 해마다 표와 그 줄 끝 요약이다. 열은 그림의 해와, 줄은 왼쪽 이름과 같은 자리에 선다. */
import { memo } from 'react';

import type { WholeLine } from '../utils/whole-lines';

export const WholeTable = memo(function WholeTable({
  years,
  lines
}: {
  readonly years: readonly string[];
  readonly lines: readonly WholeLine[];
}) {
  return (
    <table className='w-full table-fixed border-collapse text-center text-table tabular-nums'>
      <caption className='sr-only'>
        해마다 낙찰 건수, 하한과의 차이(가운데 값), 내 사업장이 넣은 공고 수
      </caption>
      <thead>
        <tr className='h-(--past-head) align-bottom'>
          <th scope='col' className='w-0 p-0'>
            <span className='sr-only'>값의 이름</span>
          </th>
          {years.map((year) => (
            <th key={year} scope='col' className='p-0 pb-1 font-semibold text-ink-2'>
              {year}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map(({ key, name, cells }) => (
          <tr key={key} className='h-(--past-row)'>
            <th scope='row' className='p-0'>
              <span className='sr-only'>{name}</span>
            </th>
            {years.map((year, index) => (
              <td
                key={year}
                className={
                  cells[index] === '–' ? 'p-0 text-ink-3' : 'p-0 whitespace-nowrap text-ink-1'
                }
              >
                {cells[index]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
});

export const WholeSums = memo(function WholeSums({
  lines
}: {
  readonly lines: readonly WholeLine[];
}) {
  return (
    <ul aria-label='전체 기간 요약' className='pt-(--past-head) text-table text-ink-3 tabular-nums'>
      {lines.map(({ key, name, sum }) => (
        <li key={key} className='flex h-(--past-row) items-center gap-0.75 pl-2 whitespace-nowrap'>
          <span className='sr-only'>{name}</span>
          {sum.label} <b className='text-ink-1'>{sum.value}</b>
        </li>
      ))}
    </ul>
  );
});
