/**
 * @module 책임: 패널이 모은 사실에서 Server에 남길 eaT 관측(공고번호·eaT 판정·넣은 금액) 한 벌을 정하는 순수 규칙을 소유한다(#272,
 * ADR 0078 결정 7). 보내는 일은 background가, 언제 보낼지는 panel이 한다.
 */
import type { RecordBusinessEatObservationCommand } from '@eatbid/contracts/api/v1/me';

import type { PanelFacts } from './panel-facts';

/** 등록 사업장 하나에 남길 관측이다. `key`가 같으면 같은 관측이라 패널이 다시 보내지 않는다. */
export interface EatObservationOrder {
  readonly businessId: string;
  readonly observation: RecordBusinessEatObservationCommand;
  readonly key: string;
}

/**
 * 셋이 모두 있을 때만 낸다: 등록과 맞춘 업체, 공고 상세의 공고번호, eaT 판정과 넣은 금액. 하나라도 못 읽었으면 내지 않는다 — 판정을
 * 모름으로 두거나 넣은 금액을 못 읽은 것을 "안 넣음"으로 바꿔 남기면 사실이 아닌 관측이 된다(AGENTS 3).
 *
 * 값 조회 답은 보지 않는다. 학습 맞춤이 꺼졌거나 공고 배정이 없어도 자기 업체가 eaT에서 본 것은 남는다. 열린 공고에서 번호를 못
 * 찾으면 Server가 남기지 않는다.
 *
 * eaT 응답 원문·사업자번호·업체 이름은 싣지 않는다. 누구의 관측인지는 등록 사업장 id와 사이트 세션이 말한다.
 */
export function eatObservationOrder(facts: PanelFacts): EatObservationOrder | null {
  const { reading, match } = facts;
  if (match?.kind !== 'matched' || reading === null) return null;
  const { bidNo, ability, submission } = reading;
  if (bidNo === null || ability === null || submission === null) return null;
  const observation: RecordBusinessEatObservationCommand = {
    bidNo,
    ability: ability.able ? { able: true } : { able: false, reason: ability.reason },
    submittedAmount: submission.kind === 'submitted' ? { amount: `${submission.won}.00`, currency: 'KRW' } : null,
  };
  return { businessId: match.businessId, observation, key: JSON.stringify([match.businessId, observation]) };
}
