/** @module 책임: 펼친 사업장별 추천의 제목이다. 표와 사업장 하나의 목록이 함께 쓰고, 거름을 바꾼 단추가 사라지면 초점이 여기로 온다. */
import { NOTICES_HEADING } from '@/app/(workspace)/work/_utils/notices-heading';

export function SheetHead({ name }: { readonly name: string }) {
  return (
    <span id={NOTICES_HEADING} tabIndex={-1} className='outline-none'>
      {name}
    </span>
  );
}
