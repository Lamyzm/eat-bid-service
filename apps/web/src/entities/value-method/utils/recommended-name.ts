/** @module 책임: `eatbid 추천`을 부르는 이름을 정한다. 한 방식과 합쳤으면 뒤에 그 방식을 붙인다. 홈, 결과, 넣을 공고, 공고 상세가 같은 이름을 쓴다. */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { SOURCE_NAME } from './selected-source';

/** 이름 자리가 좁은 표와 단추에서 쓴다. 방식까지 붙여도 잘리지 않아야 한다. */
export const RECOMMENDED_SHORT = '추천';
export const RECOMMENDED_NAME = `eatbid ${RECOMMENDED_SHORT}`;

/** 글만 쓰는 자리의 이름이다(`eatbid 추천 K2`). 눈으로 읽는 자리는 `MergedName`이 방식을 작게 그린다. @param sole 합친 방식이다. 섞였거나 모르면 null이다. */
export function recommendedNameOf(sole: SelectableValueMethod | null): string {
  return `eatbid ${shortRecommendedNameOf(sole)}`;
}

/** 그림 안의 값표처럼 좁은 자리에 적는 이름이다(`추천 K2`). */
export function shortRecommendedNameOf(sole: SelectableValueMethod | null): string {
  return sole === null ? RECOMMENDED_SHORT : `${RECOMMENDED_SHORT} ${SOURCE_NAME[sole]}`;
}
