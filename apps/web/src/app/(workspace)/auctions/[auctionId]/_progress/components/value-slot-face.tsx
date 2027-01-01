/** @module 책임: 첫 칸의 둘째 자리에 설 것 — 고른 사업장의 값, 재공고, 사업장을 못 읽었다는 말 — 을 고른 대로 그린다. */
import { customerStateCopy } from '@eatbid/state-words';

import { OfferValue } from '@/entities/own-value/components/offer-value';

import type { ValueSlot } from '../utils/value-slot';
import { RebidValue } from './rebid-value';
import './notice-value.css';

export function ValueSlotFace({
  slot,
  hasBelow
}: {
  readonly slot: ValueSlot;
  readonly hasBelow: boolean;
}) {
  switch (slot.kind) {
    case 'offer':
      return <OfferValue name={slot.name} face={slot.face} hasBelow={hasBelow} />;
    case 'rebid':
      return <RebidValue rebid={slot.rebid} />;
    case 'read-failed':
      return (
        <p data-slot='notice-value' className='text-control font-semibold'>
          {customerStateCopy('block.read-failed', { subject: '사업장' }).title}
        </p>
      );
    case 'none':
      return null;
  }
}
