/** 최근 넣은 지역과 품목으로 거른 처음 목록의 조건이다. 브라우저 시험과 자료의 단위 시험이 함께 쓴다. */
import { RECENT_ITEMS, RECENT_LABELS, workArea } from './areas';
import type { NoticeNarrowing } from './filter';

/** 최근 넣은 지역과, 그 시도의 전체 제한이다. 시험 자료의 최근 지역에는 두 시도의 전체가 이미 들어 있다. */
export const RECENT_AREAS: NoticeNarrowing = {
  eligibilityArea: RECENT_LABELS.map((label) => workArea(label).codeValueId),
  eligibilityUnknown: 'exclude'
};
/** 처음 목록의 품목 거름이다. 품목이 적히지 않은 공고도 함께 나온다. */
export const RECENT_KINDS: NoticeNarrowing = { items: [...RECENT_ITEMS], itemUnknown: 'include' };
/** 처음 목록이다. */
export const RECENT: NoticeNarrowing = { ...RECENT_AREAS, ...RECENT_KINDS };
