/** @module 책임: 값 방식 넷을 결과 화면이 부르는 이름을 정한다. `selected`는 그달에 업체마다 고른 방식이고 이름은 `eatbid 추천`이다. */
import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';

import {
  RECOMMENDED_NAME,
  recommendedNameOf
} from '@/entities/value-method/utils/recommended-name';
import { SOURCE_NAME } from '@/entities/value-method/utils/selected-source';

export const METHOD_NAME: Readonly<Record<ValueMethod, string>> = {
  ...SOURCE_NAME,
  selected: RECOMMENDED_NAME
};

/** 단추·표·범례가 방식을 부르는 이름이다. `eatbid 추천`이 한 방식과 같으면 그 방식을 뒤에 붙인다. */
export function methodText(method: ValueMethod, sole: SelectableValueMethod | null): string {
  return method === 'selected' ? recommendedNameOf(sole) : METHOD_NAME[method];
}
