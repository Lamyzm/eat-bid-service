/**
 * @module 책임: 이 통화를 마친 뒤 이어서 전화할 업체를 전화할 곳의 차례에서 고른다. 지금 전화할 수 없거나 오늘 이미 연락한 업체는 건너뛴다(#1693).
 */
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-list/utils/present-call-list';
import { kstDayOf } from '@/shared/lib/kst-text';

function callable({ firm, next }: CallFirm, today: string): boolean {
  if (next.kind !== 'ready') return false;
  if (firm.lastContact !== null && kstDayOf(firm.lastContact.at) === today) return false;
  return firm.nextContactOn === null || firm.nextContactOn <= today;
}

/** 지금 업체의 다음부터 찾고, 끝까지 없으면 맨 앞부터 이어서 찾는다. 전화할 업체가 없으면 null이다. */
export function nextFirmAfter(
  firms: readonly CallFirm[],
  supplierPartyId: string,
  today: string
): CallFirm | null {
  const at = firms.findIndex((firm) => firm.id === supplierPartyId);
  const ahead = [...firms.slice(at + 1), ...firms.slice(0, Math.max(at, 0))];
  return ahead.find((firm) => callable(firm, today)) ?? null;
}
