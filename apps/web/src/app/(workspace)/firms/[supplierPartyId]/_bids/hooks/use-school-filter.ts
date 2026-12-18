/**
 * @module 책임: 넣은 공고 표의 학교 거르기 상태(주소 `school`)를 읽고 바꾼다. 오른쪽 열 `표에서 보기`가 걸고, 표의 `해제`가 푼다.
 */
'use client';

import { useQueryState } from 'nuqs';

import { firmSearchParsers } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-search';

export function useSchoolFilter() {
  // 화면 안 거르기라 기록을 쌓지 않고, 서버를 다시 읽지 않는다(표 줄은 이미 다 받았다).
  return useQueryState('school', firmSearchParsers.school.withOptions({ history: 'replace' }));
}
