/**
 * @module 책임: 전국 탭 시도 표를 그린다 — 시도마다 낙찰 공고·보통 참여·낙찰 값 가운데(core9). 줄 머리 단추가 그 시도를 고른다(지도와 같은 고름).
 */
'use client';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { SidoRowView } from '../utils/present-national';

export function SidoTable({
  sidos,
  selected,
  onSelect
}: {
  readonly sidos: readonly SidoRowView[];
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
}) {
  return (
    <section
      aria-labelledby='national-sido-title'
      className='national-sido rounded-panel bg-panel px-2 pt-4 pb-2 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-2 px-3 pb-2'>
        <h2 id='national-sido-title' className='text-label font-bold text-ink-1'>
          시도
        </h2>
        <span className='text-table font-medium text-ink-3'>{formatCount(sidos.length, '곳')}</span>
      </div>
      <Table density='kit'>
        <caption className='sr-only'>
          시도별 낙찰 공고. 시도를 누르면 시군구 표가 그 시도로 바뀌어요.
        </caption>
        <TableHeader>
          <TableRow>
            {/* 이름 칸은 글자 폭(`w-px`)이고 남는 폭은 숫자 칸들이 나눠 갖는다 — 표가 판을 채워도 이름과 첫 숫자 사이가 크게 벌어지지 않는다. */}
            <TableHead scope='col' className='w-px'>
              시도
            </TableHead>
            <TableHead scope='col'>낙찰 공고</TableHead>
            <TableHead scope='col'>보통 참여</TableHead>
            <TableHead scope='col'>
              {/* 좁은 표(375)에서는 머리를 줄여 값의 %p가 잘리지 않게 한다(시군구 표와 같은 꼴). */}
              <span className='hidden @sm/table:inline'>낙찰 값 가운데</span>
              <span className='@sm/table:hidden'>가운데 값</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sidos.map((sido) => {
            const on = sido.id === selected;
            return (
              <TableRow
                key={sido.id}
                data-state={on ? 'selected' : undefined}
                className={on ? '[&>*]:bg-brand-weak' : undefined}
              >
                <TableHead scope='row'>
                  <button
                    type='button'
                    aria-pressed={on}
                    onClick={() => onSelect(sido.id)}
                    className='font-semibold text-ink-1 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-pressed:text-brand-strong'
                  >
                    {sido.name}
                  </button>
                </TableHead>
                <TableCell className='tabular-nums'>{formatCount(sido.auctionCount)}</TableCell>
                <TableCell className='tabular-nums'>
                  <AreaFigure figure={sido.participants} />
                </TableCell>
                <TableCell className='tabular-nums'>
                  <AreaFigure figure={sido.median} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className='px-3 pt-2 text-table text-ink-3'>
        공고 50건 아래는 –로 비워요.
      </p>
    </section>
  );
}
