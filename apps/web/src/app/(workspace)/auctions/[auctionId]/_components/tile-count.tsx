/** @module 책임: 칸의 큰 숫자 자리에 서는 등수와 건수다. 화면에 처음 들어올 때와 기준 사업장이나 품목을 바꿀 때 숫자가 굴러간다. */
import { groupDigits } from '@/shared/lib/number-format';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';

export function TileCount({ value }: { readonly value: number }) {
  return <EntryNumber>{groupDigits(value)}</EntryNumber>;
}
