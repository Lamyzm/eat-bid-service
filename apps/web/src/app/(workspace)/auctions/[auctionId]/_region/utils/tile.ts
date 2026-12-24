/** @module 책임: 지역 낙찰률 칸의 주소 이름과 색, 공고의 지역과 품목으로 된 제목을 정한다. */
import { itemText, type Notice } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';

export const REGION_TILE = { id: 'region', title: '지역 낙찰률', tone: 'sky' } as const;

export function regionTitle({ sido, items }: Notice): string {
  if (sido === null) return REGION_TILE.title;
  return items.length === 0 ? `${sido.name} 낙찰률` : `${sido.name} ${itemText(items)} 낙찰률`;
}
