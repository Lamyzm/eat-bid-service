/** @module 책임: 값 방식 넷을 결과 화면이 부르는 이름과 차례를 정한다. `selected`는 그달에 업체마다 고른 방식이고 이름은 `eatbid 추천`이다. */
import { VALUE_METHODS, type ValueMethod } from '@eatbid/contracts/api/v1/me';

export const METHODS: readonly ValueMethod[] = VALUE_METHODS;

export const METHOD_NAME: Readonly<Record<ValueMethod, string>> = {
  selected: 'eatbid 추천',
  k2: 'K2',
  b0: 'B0',
  v6: 'V6'
};
