/**
 * @module 책임: 계정 이용권 줄들로 지금 이용권이 살아 있는지·끝났는지·받은 적이 없는지와 그 만료일을 정하는 규칙을 소유한다
 * (ADR 0089 결정 1·2, ADR 0096 결정 1).
 *
 * DB와 시계를 모르는 순수 함수다. "살아 있다"는 값 판정(`AccountPassReader.holdsActivePass`)과 같은 반열림 `[시작, 끝)`이다 —
 * 고객 준비 상태의 이용권 줄과 값이 서로 다른 답을 내지 않게 한다. 자리 걸림(ADR 0116)은 공고마다라 여기서 보지 않는다.
 */
import { Temporal } from "@eatbid/domain";

import { covers, kstDateOf } from "./account-pass-period";

const KST = "Asia/Seoul";

/** 취소하지 않은 이용권 줄 하나의 기간이다. 해지로 비운 줄(시작 = 끝)도 받지만 아무 시각도 품지 않는다. */
export interface PassPeriodRecord {
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
}

export type PassStanding =
  | { readonly kind: "none" }
  | { readonly kind: "active"; readonly endsAt: Temporal.Instant; readonly expiresOn: Temporal.PlainDate; readonly endingSoon: boolean }
  | { readonly kind: "ended"; readonly endsAt: Temporal.Instant; readonly expiresOn: Temporal.PlainDate };

function isBefore(left: Temporal.Instant, right: Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

/** 화면의 만료일은 끝 직전의 KST 날짜다(ADR 0089 결정 2). 끝이 KST 0시이므로 그 전날이다. */
function expiryDateOf(endsAt: Temporal.Instant): Temporal.PlainDate {
  return kstDateOf(endsAt.subtract({ nanoseconds: 1 }));
}

/**
 * 지금을 품는 줄이 있으면 `active`다. 만료일은 그 줄에서 맞닿거나 겹쳐 이어지는 줄들의 마지막 끝이다 — 연장은 옛 끝에서 이어 붙으므로
 * (`nextPassPeriod`) 고객이 받는 마지막 날이 거기다. 틈을 두고 떨어진 뒷줄은 이어지지 않으니 넣지 않는다.
 *
 * 지금을 품는 줄이 없으면 이미 끝난 줄이 있을 때 `ended`(그 가운데 가장 늦은 끝), 없으면 `none`이다. 아직 시작하지 않은 줄만 있는
 * 계정도 지금 값을 받지 못하므로 `none`이다.
 *
 * 운영 고객 목록은 줄들의 `max(끝)`을 쓴다. 정상 흐름(연장은 살아 있는 마지막 끝에서 잇고, 취소는 마지막 줄만, 해지는 빈 줄)에서는
 * 틈 있는 줄·미래 줄만 있는 계정이 생기지 않아 두 답이 같다. 옮겨 온 줄(ADR 0089 결정 8)에 틈이 있으면 여기는 "지금 값을 받는가"를
 * 따른다 — 고객 화면이 값 판정과 어긋나지 않는 쪽을 고른다.
 *
 * `endingSoon`은 끝이 지금부터 KST 달력으로 `endingSoonDays`일 뒤 안쪽(같거나 이른)인가다. 운영 고객 목록의 `ending` 판정과 같은
 * 식이라 고객 화면과 운영 화면의 `만료 7일 전`이 어긋나지 않는다.
 */
export function passStanding(
  periods: readonly PassPeriodRecord[],
  now: Temporal.Instant,
  endingSoonDays: number,
): PassStanding {
  const counted = periods.filter((period) => isBefore(period.startsAt, period.endsAt));
  const holding = counted.filter((period) => covers({ ...period, at: now }));
  if (holding.length > 0) {
    let endsAt = holding[0]!.endsAt;
    for (const period of holding) if (isBefore(endsAt, period.endsAt)) endsAt = period.endsAt;
    let extended = true;
    while (extended) {
      extended = false;
      for (const period of counted) {
        if (!isBefore(endsAt, period.startsAt) && isBefore(endsAt, period.endsAt)) {
          endsAt = period.endsAt;
          extended = true;
        }
      }
    }
    const endingBefore = now.toZonedDateTimeISO(KST).add({ days: endingSoonDays }).toInstant();
    return { kind: "active", endsAt, expiresOn: expiryDateOf(endsAt), endingSoon: !isBefore(endingBefore, endsAt) };
  }
  let lastEnded: Temporal.Instant | null = null;
  for (const period of counted) {
    if (isBefore(now, period.endsAt)) continue;
    if (lastEnded === null || isBefore(lastEnded, period.endsAt)) lastEnded = period.endsAt;
  }
  return lastEnded === null ? { kind: "none" } : { kind: "ended", endsAt: lastEnded, expiresOn: expiryDateOf(lastEnded) };
}
