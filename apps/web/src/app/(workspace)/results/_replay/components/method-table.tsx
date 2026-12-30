/** @module 책임: 내가 넣은 값과 방식마다의 낙찰 건수·금액을 표로 그린다. 방식 줄을 누르면 여섯 칸의 값 방식이 바뀐다. */
'use client';

import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';
import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';

import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import type { MethodLine } from '../utils/method-lines';
import './model.css';

export function MethodTable({
  lines,
  sole,
  picked,
  onPick
}: {
  readonly lines: readonly MethodLine[];
  /** `eatbid 추천`과 합친 방식이다. */
  readonly sole: SelectableValueMethod | null;
  readonly picked: ValueMethod;
  readonly onPick: (method: ValueMethod) => void;
}) {
  return (
    <table data-slot='method-table' className='w-full text-label tabular-nums'>
      <thead>
        <tr className='text-table text-tile-sub'>
          <th scope='col'>
            <span className='sr-only'>값</span>
          </th>
          <th scope='col' className='font-medium'>
            낙찰
          </th>
          <th scope='col' className='font-medium'>
            낙찰 금액
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map(({ method, note, won, amount }) => (
          <tr key={method ?? 'mine'} data-picked={method === picked || undefined}>
            <th scope='row'>
              {method === null ? (
                <LineName name='내가 넣은 값' note={note} />
              ) : (
                <Button
                  variant='ghost'
                  interaction='quiet'
                  aria-pressed={method === picked}
                  className='static block h-auto w-full rounded-focus p-0 text-left text-label text-inherit after:absolute after:inset-0 hover:bg-transparent hover:text-inherit focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:-outline-offset-3 focus-visible:after:outline-current'
                  onClick={() => onPick(method)}
                >
                  <LineName name={<MethodLabel method={method} sole={sole} />} note={note} />
                </Button>
              )}
            </th>
            <td className='text-subhead font-bold'>{won}</td>
            <td>{amount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LineName({ name, note }: { readonly name: ReactNode; readonly note: string }) {
  return (
    <>
      <span className='block font-bold'>{name}</span>
      <span data-slot='method-note' className='text-table leading-snug font-medium'>
        {note}
      </span>
    </>
  );
}
