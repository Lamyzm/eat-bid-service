/**
 * @module 책임: 명단이 나오기 전 공고의 지금 — 마감까지, 개찰까지, 개찰한 지, 유찰 — 과 앞뒤 단계를 시각에서 정한다. 남은 시간은 올리고 지난 시간은 내려, 아직 시각이
 * 되지 않은 공고를 지났다고 말하지 않는다.
 */
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { clockText, monthDayText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { MINUTE } from '@/app/(workspace)/auctions/[auctionId]/_utils/server-clock';
import { STAGE_TEXT } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';

export interface DurationPart {
  readonly amount: number;
  readonly unit: '일' | '시간' | '분';
}

export interface ProgressStep {
  readonly name: string;
  readonly note: string | null;
  readonly state: 'done' | 'now' | 'next';
  /** 재공고 단계만 갖는다. */
  readonly auctionId: string | null;
}

export interface Progress {
  readonly title: string;
  readonly main:
    | { readonly kind: 'duration'; readonly parts: readonly DurationPart[] }
    | { readonly kind: 'word'; readonly text: string };
  readonly steps: readonly ProgressStep[];
  /** 유찰이면 더 기다릴 명단이 없다. */
  readonly failed: boolean;
  /** 아직 값을 넣을 수 있는 때다. */
  readonly biddable: boolean;
}

/** 큰 단위 둘까지만 쓴다. `3일 5시간`, `2시간 36분`, `18분`이다. */
export function durationParts(minutes: number): readonly DurationPart[] {
  const total = Math.max(1, minutes);
  const all: readonly DurationPart[] = [
    { amount: Math.floor(total / 1440), unit: '일' },
    { amount: Math.floor((total % 1440) / 60), unit: '시간' },
    { amount: total % 60, unit: '분' }
  ];
  const first = all.findIndex(({ amount }) => amount > 0);
  return all.slice(first, first + 2).filter(({ amount }) => amount > 0);
}

/** 오늘이 아닌 시각에는 날짜를 붙인다. */
function whenText(instant: string, now: number): string {
  const today = kstDateTextOf(now) === kstDateTextOf(instantMilliseconds(instant));
  return today ? clockText(instant) : `${monthDayText(instant)} ${clockText(instant)}`;
}

function step(
  name: string,
  state: ProgressStep['state'],
  note: string | null,
  auctionId: string | null = null
): ProgressStep {
  return { name, state, note, auctionId };
}

export function presentProgress(input: {
  readonly now: number;
  readonly deadlineAt: string | null;
  readonly openedAt: string | null;
  readonly rosterExpectedAt: string | null;
}): Progress {
  const { now, deadlineAt, openedAt, rosterExpectedAt } = input;
  const opening = openedAt === null ? null : instantMilliseconds(openedAt);
  const deadline = deadlineAt === null ? null : instantMilliseconds(deadlineAt);
  const waiting = opening !== null && now >= opening;
  const beforeDeadline = !waiting && deadline !== null && now < deadline;
  const target = beforeDeadline ? deadline : opening;
  const steps = [
    step(
      STAGE_TEXT.before,
      waiting ? 'done' : 'now',
      beforeDeadline && deadlineAt !== null ? `${whenText(deadlineAt, now)} 마감` : null
    ),
    step(
      STAGE_TEXT.waiting,
      waiting ? 'now' : 'next',
      openedAt === null ? null : `${whenText(openedAt, now)} 개찰`
    ),
    step(
      STAGE_TEXT.opened,
      'next',
      rosterExpectedAt === null ? null : `보통 ${whenText(rosterExpectedAt, now)} 이후`
    )
  ];
  return {
    title:
      target === null
        ? STAGE_TEXT.before
        : waiting
          ? '개찰한 지'
          : beforeDeadline
            ? '마감까지'
            : '개찰까지',
    main:
      target === null
        ? { kind: 'word', text: '시각 모름' }
        : {
            kind: 'duration',
            parts: durationParts(
              waiting ? Math.floor((now - target) / MINUTE) : Math.ceil((target - now) / MINUTE)
            )
          },
    steps,
    failed: false,
    // 마감을 모르는 공고는 서버도 마감 전으로 보고 값을 준다.
    biddable: !waiting && (deadline === null || now < deadline)
  };
}

/** 재공고를 찾았을 때만 셋째 단계를 둔다. 못 찾은 것을 없다고 말하지 않는다. */
export function presentFailed(input: {
  readonly now: number;
  readonly openedAt: string;
  readonly rebidId: string | null;
}): Progress {
  const { now, openedAt, rebidId } = input;
  return {
    title: '이 공고',
    main: { kind: 'word', text: STAGE_TEXT.failed },
    steps: [
      step('개찰', 'done', whenText(openedAt, now)),
      step(STAGE_TEXT.failed, 'now', null),
      ...(rebidId === null ? [] : [step('재공고', 'next', null, rebidId)])
    ],
    failed: true,
    biddable: false
  };
}
