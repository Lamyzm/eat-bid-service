/** @module 책임: 기록을 받은 사람이 eatbid에 전화하는 칸을 그린다(ADR 0163). */
import { Icons } from '@/shared/ui/icons';

import { RecordTile } from './record-tile';

export function ContactTile({ phoneNumber }: { readonly phoneNumber: string }) {
  return (
    <RecordTile name='contact'>
      <p>
        eatbid<small className='tabular-nums'>{phoneNumber}</small>
      </p>
      <a href={`tel:${phoneNumber.replaceAll('-', '')}`} className='pressable'>
        <Icons.phone aria-hidden className='size-5.5' />
        전화하기
      </a>
    </RecordTile>
  );
}
