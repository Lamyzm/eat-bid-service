/**
 * @module 책임: 업체 찾기의 목록, 점 그래프, 전체 표에 흩어진 `담기` 단추가 함께 쓸 것(담은 업체, 보내는 중인 업체, 담고 빼기)을 갖고 나눠 준다. 고객이 있는
 * 지역·품목인지 묻는 창도 여기서 하나만 연다(#1689).
 */
'use client';

import { createContext, use, useMemo, type ReactNode } from 'react';

import type { OperatorCallListV1Response } from '@/api/operator-calls';
import { SeatTakenDialog } from '@/app/(admin)/admin/firms/_call-list/components/seat-taken-dialog';
import { useAddFirm } from '@/app/(admin)/admin/firms/_call-list/hooks/use-add-firm';
import { useRemoveFirm } from '@/app/(admin)/admin/firms/_call-list/hooks/use-remove-firm';
import { cn } from '@/shared/lib/cn';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { FirmRow } from '../utils/firm-rows';

interface Picks {
  /** 담은 업체들이다. 통화 목록을 읽지 못했으면 null이고, 담았는지 몰라 누르지 못하게 한다. */
  readonly picked: ReadonlySet<string> | null;
  readonly sending: (supplierPartyId: string) => boolean;
  readonly toggle: (row: FirmRow) => void;
}

const PicksContext = createContext<Picks | null>(null);

function usePicks(): Picks {
  const picks = use(PicksContext);
  if (picks === null) throw new Error('PickButton은 FirmPicks 안에서만 쓴다.');
  return picks;
}

export function FirmPicks({
  calls,
  children
}: {
  readonly calls: OperatorCallListV1Response | null;
  readonly children: ReactNode;
}) {
  const adding = useAddFirm();
  const removing = useRemoveFirm();
  const firms = calls?.firms ?? null;
  const picked = useMemo(
    () => (firms === null ? null : new Set(firms.map(({ supplierPartyId }) => supplierPartyId))),
    [firms]
  );
  const { taken } = adding;
  const picks: Picks = {
    picked,
    sending: (id) => adding.sending.has(id) || removing.sending.has(id),
    toggle: ({ firm: { supplierPartyId }, name, placeText }) => {
      if (picked?.has(supplierPartyId)) void removing.send({ supplierPartyId });
      else void adding.add({ supplierPartyId, name, placeText });
    }
  };
  return (
    <PicksContext value={picks}>
      {children}
      <SeatTakenDialog
        purpose='add'
        taken={taken}
        sending={taken !== null && adding.sending.has(taken.firm.supplierPartyId)}
        onConfirm={adding.addAnyway}
        onDismiss={adding.dismiss}
      />
    </PicksContext>
  );
}

/** 누르면 담고, 담긴 업체를 누르면 뺀다. 전화하지 않을 업체는 담지 못한다. */
export function PickButton({
  row,
  className
}: {
  readonly row: FirmRow;
  readonly className?: string;
}) {
  const { picked, sending, toggle } = usePicks();
  const { supplierPartyId, setAside } = row.firm;
  const inList = picked?.has(supplierPartyId) ?? false;
  return (
    <LoadingButton
      variant={inList ? 'chip-brand' : 'outline'}
      size='sm'
      className={cn(
        'h-11 w-full px-0 text-control font-bold',
        !inList && 'border-line bg-panel text-brand-strong hover:bg-surface',
        className
      )}
      disabled={picked === null || (!inList && setAside.includes('declined'))}
      loading={sending(supplierPartyId)}
      onClick={() => toggle(row)}
    >
      {inList ? '담김' : '담기'}
      <span className='sr-only'>
        , {row.name}
        {inList ? ', 누르면 빼요' : ''}
      </span>
    </LoadingButton>
  );
}
