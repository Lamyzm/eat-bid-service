/** @module 책임: 결과 `내 공고`의 route 로딩을 실제 판과 같은 뼈대에 연결한다. 틀은 layout이, 탭 줄은 뼈대의 판 머리가 그린다. */
import { MineScreenSkeleton } from './_mine/components/mine-skeleton';

export default function Loading() {
  return <MineScreenSkeleton />;
}
