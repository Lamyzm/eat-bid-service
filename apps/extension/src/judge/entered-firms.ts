/**
 * @module 책임: 지금 공고에 넣은 것을 확인한 내 사업장 칸(`넣음 9곳`, 펼치면 사업장마다의 표시)이 보일 이름과 수를 정하는 규칙을 소유한다(PDR-0047
 * 결정 2). 다른 사업장이 얼마를 넣었는지는 다루지 않는다.
 */
import type { BusinessMatch, PanelNoticeFact } from './server-facts';

export interface EnteredFirm {
  readonly name: string;
  readonly entered: boolean;
  /** 지금 eaT에 로그인한 사업장이다. */
  readonly me: boolean;
}

/** `count`는 넣은 것을 확인한 사업장 수다. 0은 아무도 넣지 않았다는 뜻이 아니라 확인한 곳이 없다는 뜻이다(AGENTS 3). */
export type EnteredFirms =
  | { readonly state: 'pending' }
  | { readonly state: 'known'; readonly count: number; readonly firms: readonly EnteredFirm[] };

const UNNAMED = '업체 이름 모름';

/**
 * 사업장이 하나면 볼 것이 없어 null이다. `seenHere`는 지금 eaT 화면이 이 사업장의 투찰을 받았다고 한 것이다. 서버는 넣은 금액까지 읽은 사업장만 세므로,
 * 금액을 못 읽은 공고에서 맨 위 판의 `넣음`과 이 칸의 수가 어긋나지 않게 합친다.
 */
export function enteredFirms(match: BusinessMatch | undefined, record: PanelNoticeFact | undefined, meName: string | null, seenHere: boolean): EnteredFirms | null {
  if (match === undefined) return { state: 'pending' };
  if (match.kind !== 'matched' || match.businesses.length < 2) return null;
  const response = record?.kind === 'answered' ? record.response : null;
  const known = new Set(response !== null && 'enteredBusinessIds' in response ? response.enteredBusinessIds : []);
  const firms = match.businesses.map((business) => {
    const me = business.businessId === match.businessId;
    return { name: (me ? meName : null) ?? business.label ?? UNNAMED, entered: known.has(business.businessId) || (me && seenHere), me };
  });
  return { state: 'known', count: firms.filter((firm) => firm.entered).length, firms };
}
