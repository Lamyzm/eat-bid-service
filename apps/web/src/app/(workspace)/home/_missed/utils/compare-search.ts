/** @module 책임: 고른 묶음을 주소에 적는 이름(`compare`)과 읽는 법을 소유한다. 서버의 첫 읽기와 브라우저가 같은 묶음을 읽는다. */
import { parseAsStringLiteral } from 'nuqs/server';

import { COMPARE_GROUP_KEYS, FIRST_GROUP } from './compare-groups';

export const COMPARE_SEARCH_KEY = 'compare';
export const compareGroupParser = parseAsStringLiteral(COMPARE_GROUP_KEYS).withDefault(FIRST_GROUP);
