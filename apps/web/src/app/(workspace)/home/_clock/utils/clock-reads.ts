/**
 * @module 책임: 시계 칸 하나를 그릴 답 한 벌의 꼴과, 새로 읽은 벌이 지금 보이는 벌을 대신해도 되는지를 정한다. 요약과 목록은 따로 읽으므로 새 공고가 반영되면 한동안 서로 다른
 * 때의 답이 모인다.
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type { DayReads } from './day-count';

/** 모두 같은 사업장과 같은 날의 것이다. */
export interface ClockReads {
  readonly home: MyHomeV2Response;
  readonly picked: readonly string[];
  readonly today: DayReads;
  readonly next: DayReads | null;
}

/** 요약과 목록이 같은 공고 build에서 나왔는가다. */
const isOneBuild = ({ ahead, listed }: DayReads) =>
  listed === null || listed.built.builds.notices === ahead.built.builds.notices;

/**
 * 새 요약에 옛 목록이 붙은 벌은 앞 벌을 대신하지 않는다. 읽지 못했다는 표시(`–`)가 옛 `0건`을 거쳐 새 수가 되기 때문이다. 사업장이나 날이 바뀌었으면 앞 벌이 이미 다른
 * 것을 말하므로 바로 바꾼다. 앞 벌을 지키는 동안에는 홈 집계도 앞 것이라, 공고 조회가 계속 실패하면 이 칸만 앞 수에 머문다.
 */
export function takesOver(next: ClockReads, kept: ClockReads): boolean {
  if (next.picked !== kept.picked || next.home.today !== kept.home.today) return true;
  return isOneBuild(next.today) && (next.next === null || isOneBuild(next.next));
}
