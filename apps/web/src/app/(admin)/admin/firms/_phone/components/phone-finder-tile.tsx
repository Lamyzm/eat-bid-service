/** @module 책임: 전화할 곳에서 번호가 없는 업체를 골랐을 때, 낙찰 칸이 서던 자리에 그 업체의 번호 칸을 세운다(#1685). */
'use client';

import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';
import { ReadFailure } from '@/shared/ui/empty-state';

import { usePhoneCommands } from '../hooks/use-phone-commands';
import type { PhoneDrafts } from '../hooks/use-phone-drafts';
import { usePhoneFinder, type PhoneFinderState } from '../hooks/use-phone-finder';
import { PhoneCells, PhoneCellsSkeleton } from './phone-cells';

interface PhoneFinderTileProps {
  readonly firm: OperatorCallFirm;
  readonly name: string;
  readonly areas: OperatorCallListV1Response['areas'];
  /** 적던 번호다. 이 칸이 언제까지 서는지를 함께 정하므로 부르는 쪽이 갖는다. */
  readonly drafts: PhoneDrafts;
  readonly className?: string;
}

export function PhoneFinderTile({ firm, name, areas, drafts, className }: PhoneFinderTileProps) {
  const commands = usePhoneCommands({ supplierPartyId: firm.supplierPartyId, name });
  const state = usePhoneFinder(firm, areas);
  return (
    <section
      aria-label='전화번호 찾기'
      className={`@container/phones grid min-w-0 overflow-hidden rounded-[24px] bg-panel ${className ?? ''}`}
    >
      {state.kind === 'ready' ? (
        <PhoneCells cells={state.cells} commands={commands} drafts={drafts} />
      ) : (
        <NotReady state={state} />
      )}
    </section>
  );
}

function NotReady({ state }: { readonly state: Exclude<PhoneFinderState, { kind: 'ready' }> }) {
  if (state.kind === 'reading') return <PhoneCellsSkeleton />;
  return (
    <div className='grid content-center p-4'>
      <ReadFailure subject='번호' onRetry={state.retry} retrying={state.retrying} />
    </div>
  );
}
