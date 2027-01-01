/** @module 책임: 고른 묶음을 주소에 적는 이름(`compare`)과 읽는 법을 소유한다. */
import { parseAsStringLiteral } from 'nuqs';

import { COMPARE_GROUP_KEYS, FIRST_GROUP } from './compare-groups';

export const COMPARE_SEARCH_KEY = 'compare';
export const compareGroupParser = parseAsStringLiteral(COMPARE_GROUP_KEYS).withDefault(FIRST_GROUP);
