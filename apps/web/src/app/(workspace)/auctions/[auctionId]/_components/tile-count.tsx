/** @module 책임: 칸의 큰 숫자 자리에 서는 등수와 건수다. 기준 사업장이나 품목을 바꾸면 숫자가 굴러가며 바뀐다. */
import { FlowNumber } from '@/shared/ui/flow-number';

/** 굴러가는 숫자는 위아래에 가림 여백을 둔다. 그만큼 빼서 칸이 글자로 쓴 숫자와 같은 높이를 갖게 한다. */
export function TileCount({ value }: { readonly value: number }) {
  return <FlowNumber value={value} kind={{ kind: 'count', unit: '' }} className='-my-[0.2em]' />;
}
