/**
 * @module 책임: 전화할 곳에서 번호가 없는 업체를 골랐을 때, 낙찰 칸이 서던 자리에 번호 칸을 세운다. 번호가 정해져도 다른 칸에 적던 번호가 남아 있으면 그대로 두고, 모두 끝나면 낙찰 칸으로
 * 돌아간다(#1685).
 */
'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';
import { ReadFailure } from '@/shared/ui/empty-state';

import { usePhoneCommands, type PhoneCommands } from '../hooks/use-phone-commands';
import { usePhoneDrafts, type PhoneDrafts } from '../hooks/use-phone-drafts';
import { usePhoneFinder } from '../hooks/use-phone-finder';
import { PhoneCells, PhoneCellsSkeleton } from './phone-cells';

interface PhoneFinderTileProps {
  readonly firm: OperatorCallFirm;
  readonly name: string;
  /** 전화할 번호가 없어 찾아야 한다. */
  readonly missing: boolean;
  readonly areas: OperatorCallListV1Response['areas'];
  /** 번호 칸이 낙찰 칸으로 바뀌었다. */
  readonly onFound: () => void;
  readonly className?: string;
  /** 번호를 찾을 일이 없을 때 서는 칸이다. */
  readonly children: ReactNode;
}

export function PhoneFinderTile({
  firm,
  name,
  missing,
  areas,
  onFound,
  className,
  children
}: PhoneFinderTileProps) {
  const commands = usePhoneCommands({ supplierPartyId: firm.supplierPartyId, name });
  const drafts = usePhoneDrafts();
  const finding = missing || drafts.any;
  const wasFinding = useRef(finding);
  useEffect(() => {
    if (wasFinding.current && !finding) onFound();
    wasFinding.current = finding;
  }, [finding, onFound]);
  if (!finding) return children;
  return (
    <section
      aria-label='전화번호 찾기'
      className={`@container/phones grid min-w-0 overflow-hidden rounded-[24px] bg-panel ${className ?? ''}`}
    >
      <FinderCells firm={firm} areas={areas} commands={commands} drafts={drafts} />
    </section>
  );
}

function FinderCells({
  firm,
  areas,
  commands,
  drafts
}: Pick<PhoneFinderTileProps, 'firm' | 'areas'> & {
  readonly commands: PhoneCommands;
  readonly drafts: PhoneDrafts;
}) {
  const state = usePhoneFinder(firm, areas);
  switch (state.kind) {
    case 'reading':
      return <PhoneCellsSkeleton />;
    case 'failed':
      return (
        <div className='grid content-center p-4'>
          <ReadFailure subject='번호' onRetry={state.retry} retrying={state.retrying} />
        </div>
      );
    case 'ready':
      return <PhoneCells cells={state.cells} commands={commands} drafts={drafts} />;
  }
}
