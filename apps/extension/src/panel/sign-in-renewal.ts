/**
 * @module 책임: 패널을 쓰는 동안 사이트 로그인의 연장을 언제 부탁할지 정한다. 정말 늘릴지는 Server의 답을 본 background가 정한다.
 */
import type { Temporal } from '@eatbid/domain';

import type { PanelFacts } from '../judge/panel-facts';

/**
 * 로그인은 7일짜리이고 사이트를 여는 브라우저만 늘린다. 확장만 쓰면 아무도 늘리지 않아 쓰는 중에 로그아웃된다(#1663).
 *
 * 패널을 연 뒤 로그인이 확인되면 한 번, 며칠째 열어 둔 패널에서는 날마다 한 번 부탁한다. 연장은 하루만 지나면 다시 할 수 있어 그보다 자주 물을
 * 까닭이 없다. 부탁한 날은 이 패널만 기억한다 — 확장은 브라우저 저장소에 아무것도 두지 않는다. 실패해도 알리지 않고 다음 날이나 다음에 열 때 다시 한다.
 */
export function createSignInRenewal(renew: () => void): (facts: Pick<PanelFacts, 'session' | 'now'>) => void {
  let askedOn: Temporal.PlainDate | null = null;
  return ({ session, now }) => {
    const today = now.toPlainDate();
    if (session?.kind !== 'signed-in' || askedOn?.equals(today)) return;
    askedOn = today;
    renew();
  };
}
