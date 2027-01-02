/**
 * @module 책임: 오류 보고(Sentry)로 나가는 내용에서 투찰 기록 링크의 값을 가린다(ADR 0163). 주소 끝의 값을 아는 사람은 로그인 없이 기록을 열 수 있으므로
 * 저장소 밖 서비스의 기록에 남기지 않는다.
 *
 * 화면 주소(`/r/<값>`)와 서버 사이의 조회 주소(`/firm-records/<값>`) 둘 다 본다. 주소는 오류 본문, breadcrumb, 추적 구간의 이름과 속성에 흩어져 있어 칸을
 * 고르지 않고 글을 모두 훑는다.
 */

const RECORD_LINK = /((?:\/|%2F)(?:r|firm-records)(?:\/|%2F))[a-z0-9]{20,}/giu;
const MASKED = '$1[가림]';

export function maskRecordLinks(text: string): string {
  return text.replace(RECORD_LINK, MASKED);
}

function masked(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (typeof value === 'string') return maskRecordLinks(value);
  if (typeof value !== 'object' || value === null) return value;
  const found = seen.get(value);
  if (found !== undefined) return found;
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) copy.push(masked(item, seen));
    return copy;
  }
  // 날짜나 SDK가 붙인 instance는 글을 담은 꾸러미가 아니라 그대로 둔다.
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) {
    // SDK가 보내기 전에 쓰고 떼어 내는 칸이다. 안에 살아 있는 scope가 있어 베끼지 않는다.
    copy[key] = key === 'sdkProcessingMetadata' ? item : masked(item, seen);
  }
  return copy;
}

/** 보내기 직전의 보고 하나를 가린 사본으로 바꾼다. */
export function withoutRecordLinks<Report extends object>(report: Report): Report {
  return masked(report, new WeakMap()) as Report;
}
