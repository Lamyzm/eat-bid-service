/**
 * @module 책임: 부품 미리보기 화면 안에서만 바꾸는 검색 값 — 사업장 수(`nf`, 시안 조종판과 같은 이름), 부품 상태(`state`), 긴 이름(`long`) —
 * 의 nuqs parser를 소유한다. 고른 사업장은 세 화면이 함께 쓰는 `biz`(`shared/lib/business-ids-search.ts`)를 그대로 쓴다.
 */
import { parseAsStringLiteral } from 'nuqs/server';

import { PREVIEW_BUSINESS_COUNTS } from './preview-samples';

/** 부품마다 보이는 상태다(#1177 인수 기준 — 다 읽음·읽는 중·빈 칸·읽기 실패). 사업장 1곳·12곳은 `nf`, 긴 이름은 `long`이 고른다. */
export const PREVIEW_STATES = ['ready', 'loading', 'empty', 'failed'] as const;
export type PreviewState = (typeof PREVIEW_STATES)[number];

export const PREVIEW_STATE_LABEL: Readonly<Record<PreviewState, string>> = {
  ready: '다 읽음',
  loading: '읽는 중',
  empty: '빈 칸',
  failed: '읽기 실패'
};

export const previewSearchParsers = {
  nf: parseAsStringLiteral(PREVIEW_BUSINESS_COUNTS).withDefault('12'),
  state: parseAsStringLiteral(PREVIEW_STATES).withDefault('ready'),
  long: parseAsStringLiteral(['0', '1'] as const).withDefault('0')
};
