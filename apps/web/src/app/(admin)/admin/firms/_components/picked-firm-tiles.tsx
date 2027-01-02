/**
 * @module 책임: 전화할 곳에서 고른 업체 하나의 칸들을 잇는다. 번호를 찾는 동안에는 낙찰 칸 대신 번호 칸을, 파란 칸에는 견줄 사업자번호를 세운다(#1689·#1685).
 */
'use client';

import type { OperatorCallListV1Response } from '@/api/operator-calls';

import { CallHero, GoneHero } from '../_call-list/components/call-hero';
import type { PickedFirm } from '../_call-list/utils/picked-firm';
import { AwardTile } from '../_listed-firm/components/award-tile';
import { NextRankTile } from '../_listed-firm/components/next-rank-tile';
import { BusinessNumber } from '../_phone/components/business-number';
import { PhoneFinderTile } from '../_phone/components/phone-finder-tile';
import { usePhoneFinding } from '../_phone/hooks/use-phone-finding';

/** 좁으면 파란 칸이 한 줄을 다 쓴다. */
const HERO = '@max-3xl/calls:col-span-2';

interface PickedFirmTilesProps {
  readonly picked: Extract<PickedFirm, { kind: 'shown' | 'gone' }>;
  /** 담은 업체 수다. */
  readonly of: number;
  readonly areas: OperatorCallListV1Response['areas'];
  readonly periodName: string | null;
  readonly holding: boolean;
  readonly onHold: () => void;
  readonly onNext: (id: string) => void;
  /** 번호를 다 찾아 번호 칸이 낙찰 칸으로 바뀌었다. */
  readonly onFound: () => void;
}

export function PickedFirmTiles({
  picked,
  of,
  areas,
  periodName,
  holding,
  onHold,
  onNext,
  onFound
}: PickedFirmTilesProps) {
  const { id, name, firm } = picked.firm;
  const { finding, drafts } = usePhoneFinding(
    picked.kind === 'shown' && firm.phone === null,
    onFound
  );
  return (
    <>
      {picked.kind === 'gone' ? (
        <GoneHero firm={picked.firm} onNext={() => onNext(picked.next.id)} className={HERO} />
      ) : (
        <CallHero
          firm={picked.firm}
          at={picked.at}
          of={of}
          holding={holding}
          onHold={onHold}
          registration={finding ? <BusinessNumber supplierPartyId={id} /> : null}
          className={HERO}
        />
      )}
      {finding ? (
        <PhoneFinderTile
          firm={firm}
          name={name}
          areas={areas}
          drafts={drafts}
          className='col-span-2'
        />
      ) : (
        <>
          <AwardTile periodName={periodName} listed={firm.listed} />
          <NextRankTile periodName={periodName} listed={firm.listed} />
        </>
      )}
    </>
  );
}
