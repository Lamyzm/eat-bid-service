/**
 * @module 책임: 운영 업체 화면(업체 한 곳·업체 성적)의 업체 막대가 보일 최근 본 업체 칩을 서버에서 읽는다(#1176).
 */
import { listOperatorRecentFirmsFromServer } from '@/api/operator/server';
import { presentFirmChip, type FirmChip } from '@/capabilities/operator-firm-browse';

/** 최근 본 업체를 못 읽으면 칩 없이 막대만 둔다. 칩은 다시 찾는 편의라 화면 전체를 실패로 만들지 않는다. */
export async function loadRecentFirmChips(): Promise<readonly FirmChip[]> {
  const read = await listOperatorRecentFirmsFromServer().catch(() => null);
  return read?.kind === 'firms' ? read.response.firms.map(presentFirmChip) : [];
}
