/**
 * @module 책임: 이용권의 저장 시각(반열림 `[시작, 끝)`, 끝은 KST 0시)과 화면의 만료일(끝 − 1일, KST 달력일)을 오가는 규칙과, 누르기 전에
 * 보여 줄 새 만료일 미리보기를 소유한다.
 *
 * 미리보기는 서버 `nextPassPeriod`(entitlement/domain/account-pass-period.ts)와 같은 셈이다. 살아 있는 이용권이 있으면 그 끝부터 잇고,
 * 없으면 오늘이 첫날이다. 저장하는 값은 서버가 다시 정하므로 이 셈은 단추 글에만 쓴다.
 */
import { Temporal } from '@eatbid/domain';

const KST = 'Asia/Seoul';

export function kstDateOf(instant: Temporal.Instant): Temporal.PlainDate {
  return instant.toZonedDateTimeISO(KST).toPlainDate();
}

/** 계약의 instant 글자(`…Z`)가 가리키는 KST 날짜다. */
export function kstDateOfText(instant: string): Temporal.PlainDate {
  return kstDateOf(Temporal.Instant.from(instant));
}

/**
 * 끝이 `2027-01-09 0시`면 만료일은 `2027-01-08`이다. 끝은 그 시각을 포함하지 않으므로 바로 앞 순간의 날을 읽는다. 하루를 빼면 낮에 끈
 * 계정(끝이 `12-30 14:02`)의 만료일이 어제로 보인다.
 */
export function expiresOnOf(endsAt: string): Temporal.PlainDate {
  return kstDateOf(Temporal.Instant.from(endsAt).subtract({ nanoseconds: 1 }));
}

/** 살아 있는 끝이 지금보다 뒤면 그 끝의 날이 시작이고, 아니면 오늘이 시작이다. */
function startDateOf(now: Temporal.Instant, liveEndsAt: string | null): Temporal.PlainDate {
  if (liveEndsAt !== null) {
    const end = Temporal.Instant.from(liveEndsAt);
    if (Temporal.Instant.compare(now, end) < 0) return kstDateOf(end);
  }
  return kstDateOf(now);
}

/** N달을 이어 줄 때의 새 만료일이다. 01-31 + 1달처럼 말일이 없는 달은 Temporal이 그 달 말일로 맞춘다(서버와 같다). */
export function previewExpiry(input: {
  readonly now: Temporal.Instant;
  readonly liveEndsAt: string | null;
  readonly months: number;
}): Temporal.PlainDate {
  return startDateOf(input.now, input.liveEndsAt)
    .add({ months: input.months })
    .subtract({ days: 1 });
}

/** `직접`으로 고를 수 있는 가장 이른 만료일이다. 시작일 당일까지 받는 1일 기간이 가장 짧다. */
export function earliestExpiry(
  now: Temporal.Instant,
  liveEndsAt: string | null
): Temporal.PlainDate {
  return startDateOf(now, liveEndsAt);
}
