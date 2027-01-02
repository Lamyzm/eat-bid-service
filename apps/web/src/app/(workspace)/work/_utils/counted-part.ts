/** @module 책임: 공고를 다 세지 못한 수에 어디까지 세었는지를 적는다. 사업장별 추천과 휴대폰의 파란 칸이 같은 글을 쓴다. */
import { formatCount } from '@/shared/lib/number-format';

/** 지금 거름에 맞는 공고 가운데 `counted`건까지만 세었다. */
export interface CountedPart {
  readonly counted: number;
  /** 목록은 마감이 빠른 차례로 읽는다. 다음 쪽이 남았으면 센 것은 앞의 공고다. */
  readonly hasMore: boolean;
}

/** 다 세었으면 null이다. */
export const partOf = (counted: number, total: number, hasMore: boolean): CountedPart | null =>
  hasMore || counted < total ? { counted, hasMore } : null;

export const countedNote = ({ counted, hasMore }: CountedPart): string =>
  `${hasMore ? '마감이 빠른' : '불러온'} ${formatCount(counted)} 기준`;
