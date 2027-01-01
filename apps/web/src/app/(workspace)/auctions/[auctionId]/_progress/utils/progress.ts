/**
 * @module 책임: 명단이 나오기 전 공고의 지금 — 마감까지, 개찰까지, 개찰한 지, 유찰 — 과 앞뒤 단계를 시각에서 정한다. 남은 시간은 올리고 지난 시간은 내려, 아직 시각이
 * 되지 않은 공고를 지났다고 말하지 않는다.
 */
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import { clockText, datedText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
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
}

export interface Progress {
  readonly title: string;
  readonly main:
    | { readonly kind: 'duration'; readonly parts: readonly DurationPart[] }
    | { readonly kind: 'word'; readonly text: string };
  readonly steps: readonly ProgressStep[];
  /** 명단을 볼 수 있는 때다(`보통 10:21 이후`). 모르거나 더 기다릴 명단이 없으면 null이다. */
  readonly rosterText: string | null;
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

/** 한 덩이로 쓴 시간(`2시간 36분`)이다. */
export function durationText(main: Progress['main']): string {
  return main.kind === 'word'
    ? main.text
    : main.parts.map(({ amount, unit }) => `${amount}${unit}`).join(' ');
}

/** 오늘이 아닌 시각에는 날짜를 붙인다. */
function whenText(instant: string, now: number, yearBasis?: string): string {
  const today = kstDateTextOf(now) === kstDateTextOf(instantMilliseconds(instant));
  return today ? clockText(instant) : `${datedText(instant, yearBasis)} ${clockText(instant)}`;
}

function step(name: string, state: ProgressStep['state'], note: string | null): ProgressStep {
  return { name, state, note };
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
  const rosterText =
    rosterExpectedAt === null ? null : `보통 ${whenText(rosterExpectedAt, now)} 이후`;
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
    step(STAGE_TEXT.opened, 'next', rosterText)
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
    rosterText,
    failed: false,
    // 마감을 모르는 공고는 서버도 마감 전으로 보고 값을 준다.
    biddable: !waiting && (deadline === null || now < deadline)
  };
}

/** 재공고를 찾았을 때만 셋째 단계를 둔다. 못 찾은 것을 없다고 말하지 않는다. */
export function presentFailed(input: {
  readonly now: number;
  readonly openedAt: string;
  /** 개찰일에 해를 붙일지 견줄 시각이다. */
  readonly yearBasis?: string | undefined;
  readonly hasRebid: boolean;
}): Progress {
  const { now, openedAt, yearBasis, hasRebid } = input;
  return {
    title: '이 공고',
    main: { kind: 'word', text: STAGE_TEXT.failed },
    steps: [
      step('개찰', 'done', whenText(openedAt, now, yearBasis)),
      step(STAGE_TEXT.failed, 'now', null),
      ...(hasRebid ? [step('재공고', 'next', null)] : [])
    ],
    rosterText: null,
    failed: true,
    biddable: false
  };
}

/** 큰 글 아래의 두 줄이다. 사업장이 한 곳이면 명단을 볼 수 있는 때는 옆의 단계가 말한다. */
export function leadLines(input: {
  readonly progress: Progress;
  /** 예상 참여 업체 수다. */
  readonly crowd: number | null;
  readonly bidderCount: number | null;
  readonly isMany: boolean;
}): readonly string[] {
  const { progress, crowd, bidderCount, isMany } = input;
  const { failed, rosterText, steps } = progress;
  const lines = failed
    ? [
        ...steps.slice(0, 1).map(({ name, note }) => (note === null ? null : `${note} ${name}`)),
        bidderCount === null || bidderCount === 0
          ? null
          : `참여 업체 수 ${formatCount(bidderCount, '곳')}`
      ]
    : [
        crowd === null ? null : `예상 참여 업체 수 ${formatCount(crowd, '곳')}`,
        rosterText === null || !isMany ? null : `${STAGE_TEXT.opened} ${rosterText}`
      ];
  return lines.filter((line) => line !== null);
}
