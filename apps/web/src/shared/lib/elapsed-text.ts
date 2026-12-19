/**
 * @module 책임: 응답이 읽은 시각에서 센 경과(`방금`·`12분 전`·`8시간 전`·`3일 전`)의 화면 글을 소유한다. 수집 관제와 할 일 요약이 같은
 * 말로 쓴다(#576·#1144). 브라우저 시계를 읽지 않는다 — 서버가 판정 근거를 읽은 시각과 같은 기준이어야 한다.
 */
import { Temporal } from '@eatbid/domain';

/** 내림한 경과 분. 반올림하면 44.6분이 기준 45분과 같아 보인다. */
export function elapsedMinutes(from: string, observedAt: string): number {
  const span = Temporal.Instant.from(observedAt).since(Temporal.Instant.from(from));
  return Math.max(0, Math.floor(span.total({ unit: 'minutes' })));
}

/** `방금`·`12분 전`·`8시간 전`·`3일 전`. */
export function agoText(instant: string, observedAt: string): string {
  const minutes = elapsedMinutes(instant, observedAt);
  if (minutes < 1) return '방금';
  if (minutes < 120) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}
