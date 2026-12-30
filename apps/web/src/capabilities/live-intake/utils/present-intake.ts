/**
 * @module 책임: 줄이 새로 들어온 시각을 줄 표지의 글로 고르고, 목록에 들어오는 것의 이름(공고·결과)을 정한다(web redesign 02 §2.4).
 *
 * 경과는 응답의 `asOf`(서버가 읽고 판정한 시각)에서 센다. 브라우저 시계를 읽지 않으므로 글은 표지를 다시 읽을 때만 바뀌고, 같은
 * 응답으로 다시 그려도 흔들리지 않는다. 들어온 줄 표지 수명은 `time-policy`가 소유한다.
 */
import { Temporal } from '@eatbid/domain';
import { minutesBetween } from '@eatbid/state-words';

import { intakePoll } from '@/shared/lib/time-policy';

/** 무엇이 들어오는 목록인가. 넣을 공고는 `공고`, 결과는 `결과`다. */
export type IntakeNoun = '공고' | '결과';

const instant = (text: string): Temporal.Instant => Temporal.Instant.from(text);

function withinArrivalLife(arrivedAt: string, asOf: string): boolean {
  const life = Temporal.Duration.from({ milliseconds: intakePoll.arrivalLife });
  return Temporal.Instant.compare(instant(arrivedAt).add(life), instant(asOf)) > 0;
}

/** 줄 표지 `방금 들어옴`·`12분 전 들어옴`. 수집 뒤 30분이 지나면 표지를 떼므로 `null`이다. 들어온 시각이 없는 줄(첫 build)도 `null`이다. */
export function arrivedMarkText(arrivedAt: string | null, asOf: string | null): string | null {
  if (arrivedAt === null || asOf === null || !withinArrivalLife(arrivedAt, asOf)) return null;
  const minutes = minutesBetween(instant(arrivedAt), instant(asOf));
  return minutes < 1 ? '방금 들어옴' : `${minutes}분 전 들어옴`;
}
