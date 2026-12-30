/**
 * @module 책임: 수집이 밀려 한 갈래의 소식을 읽지 못한 상태인지와, 그때 결과가 없다는 말 대신 쓰는 글을 정한다. 홈과 전국 개찰이 같은 판정과 같은 문장을 쓴다.
 */
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { intakeUnread } from '@/shared/lib/time-policy';

/** 결과를 하나도 읽지 못한 자리의 글이다. 결과가 없다거나 안 나왔다고 하지 않는다. */
export const UNREAD_RESULTS_TEXT = '들어온 결과가 아직 없어요';

/**
 * 서버의 `late`만으로는 모자란다. 밤에는 멈춰 있어도 `late`가 아니고, 다시 시작한 직후에는 밀린 소식을 읽기 전인데도 `collecting`이다. 그래서 반영한 시각도 함께
 * 본다(#1332). 날짜로 견주지 않는 까닭은 정상인 날에도 자정이 지나면 첫 반영까지 읽지 못한 것이 되기 때문이다.
 */
export function isLaneUnread({
  late,
  through,
  asOf
}: {
  /** 서버가 늦다고 한 갈래다. */
  readonly late: boolean;
  /** 반영한 마지막 수집의 시각이다. 반영한 회차가 없으면 null, 서버가 싣지 않았으면 undefined다. */
  readonly through: string | null | undefined;
  readonly asOf: string;
}): boolean {
  if (late || through === null) return true;
  return (
    through !== undefined &&
    instantMilliseconds(through) < instantMilliseconds(asOf) - intakeUnread.after
  );
}
