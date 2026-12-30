/** @module 책임: 펼친 `eatbid 추천` — 왼쪽 내가 넣은 값과 값 방식마다의 지난 1년 낙찰, 오른쪽 달마다의 낙찰 건수 — 을 잇는다. 보기만 하고 방식을 고르지 않는다. */
'use client';

import type { CSSProperties } from 'react';
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { MergedName } from '@/entities/value-method/components/merged-name';
import {
  selectedSourceOf,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { SheetFoot } from '@/app/(workspace)/work/_components/show-notices';
import { useMethodWins } from '../hooks/use-method-wins';
import { methodRows, monthRows } from '../utils/present-method-table';
import './value.css';

export default function ValueFull() {
  const state = useMethodWins();
  return (
    <ReadFull state={state}>
      {(response, refreshing) => {
        const methods = { methods: response.methods, source: selectedSourceOf(response) };
        return (
          <TileFull>
            <Refreshing active={refreshing}>
              <TileSide description='최근 1년 동안 넣은 공고에서 이 방식의 값이었다면 낙찰받았을 건수예요'>
                <MethodTable {...methods} />
                <p data-slot='value-note-88'>
                  하한율 88% 공고에는 아직 eatbid 값을 제공하지 않아요
                </p>
              </TileSide>
            </Refreshing>
            <TileSheet title='달마다 낙찰 건수'>
              <Refreshing active={refreshing}>
                <MonthTable {...methods} />
              </Refreshing>
              <SheetFoot />
            </TileSheet>
          </TileFull>
        );
      }}
    </ReadFull>
  );
}

interface Methods extends Pick<MyValueMethodWinsV1Response, 'methods'> {
  readonly source: SelectedSource;
}

const HEAD = 'h-auto px-2 pt-0 pb-1.5 text-right text-table font-medium text-tile-sub';
const CELL =
  'border-t border-tile-line px-2 py-1.5 [@media(width>=1536px)_and_(height>1100px)]:py-7 [@media(width>=1536px)_and_(height>1100px)]:text-title text-right text-control text-tile-ink group-data-shown/method:bg-tile-ink group-data-shown/method:text-tile-ground';

function MethodTable({ methods, source }: Methods) {
  return (
    <div data-slot='value-methods'>
      <Table
        aria-label='방식별 최근 1년 낙찰'
        className='border-separate border-spacing-0 tabular-nums'
      >
        <TableHeader>
          <TableRow className='border-0 hover:bg-transparent'>
            <TableHead scope='col' className={`${HEAD} text-left`}>
              값
            </TableHead>
            <TableHead scope='col' data-column='compared' className={HEAD}>
              비교한 공고
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰
            </TableHead>
            <TableHead scope='col' className={HEAD}>
              낙찰 금액
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {methodRows(methods, source).map(
            ({ key, name, sole, note, compared, won, amount, shown }) => (
              <TableRow
                key={key}
                data-shown={shown || undefined}
                className='group/method border-0 hover:bg-transparent'
              >
                <TableHead
                  scope='row'
                  className={`${CELL} rounded-l-cta text-left whitespace-normal`}
                >
                  <strong>
                    <MergedName name={name} sole={sole} />
                  </strong>
                  <small>{note}</small>
                  <small data-slot='method-compared'>
                    비교한 공고 {compared === '–' ? compared : `${compared}건`}
                  </small>
                </TableHead>
                <TableCell data-column='compared' className={CELL}>
                  {compared}
                </TableCell>
                <TableCell className={`${CELL} text-section font-bold`}>{won}</TableCell>
                <TableCell className={`${CELL} rounded-r-cta whitespace-nowrap`}>
                  {amount}
                </TableCell>
              </TableRow>
            )
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function MonthTable({ methods, source }: Methods) {
  const { columns, rows } = monthRows(methods, source);
  return (
    <div data-slot='value-months' style={{ '--columns': columns.length } as CSSProperties}>
      <Table aria-label='달마다 낙찰 건수' className='table-fixed tabular-nums'>
        <TableHeader>
          <TableRow className='hover:bg-transparent'>
            <TableHead scope='col' className='w-12 px-2'>
              달
            </TableHead>
            {columns.map(({ key, name, sole }) => (
              <TableHead
                key={key}
                scope='col'
                data-method={key}
                className='px-2 text-table whitespace-normal **:data-[slot=merged-name]:whitespace-normal'
              >
                <MergedName name={name} sole={sole} />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ month, name, cells }) => (
            <TableRow key={month} className='hover:bg-transparent'>
              <TableHead scope='row' className='px-2 text-label text-ink-2'>
                {name}
              </TableHead>
              {cells.map(({ key, text, ratio, source: method }) => (
                <TableCell key={key} data-method={key} className='px-2 py-1.5'>
                  <span data-slot='month-bar' style={{ '--ratio': ratio ?? 0 } as CSSProperties}>
                    {ratio === null ? null : <i aria-hidden />}
                    <b>{text}</b>
                    {method === null ? null : <small>{method}</small>}
                  </span>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
