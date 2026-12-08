/**
 * @module 책임: 공고 응답과 공고 결과를 공고 상세 머리(학교·단계·공고명)와 사실 판(결과 칸 넷·eaT 공고 사실 줄)의 글로 옮긴다.
 *
 * 단계마다 결과 칸이 다르다. 개찰 전에는 하한선과 명단이 아직 없다는 말을 한 칸에 한 번만, 명단 대기도 한 칸에 한 번만 둔다 — 같은
 * 말을 여러 칸에 되풀이하지 않는다(#314 인수 기준). 모르는 값은 `모름`이다(ui-words 짧게 쓰기 4).
 */
import type { AuctionV1Response } from '@eatbid/contracts/api/v1/auctions';
import { Temporal } from '@eatbid/domain';

import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';
import { formatCount } from '@/shared/lib/number-format';

import { moneyText } from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import type {
  AuctionOutcome,
  Phase
} from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
const UNKNOWN = '모름';

export interface ResultCell {
  readonly key: 'winner' | 'winning' | 'floor' | 'below' | 'pending';
  readonly label: string;
  readonly value: string;
  /** 하한미달 칸의 분모 줄(`참여 37곳 · 하한 위 22곳`)이다. */
  readonly sub: string | null;
  readonly tone: 'plain' | 'brand' | 'danger';
}

export interface DetailHead {
  readonly organization: string;
  readonly title: string | null;
  /** "개찰 끝 · 2026-12-04(금) 11:00" 꼴이다. */
  readonly phaseText: string;
}

export interface FactsView {
  readonly cells: readonly ResultCell[];
  readonly facts: readonly { readonly label: string; readonly value: string }[];
  /** 낙찰 조건 한 줄이다. 낙찰방식을 관측하지 못했으면 null이다. */
  readonly awardRule: string | null;
}

/** "2026-12-04(금) 11:00"이다. 시각을 모르면 `모름`이다. */
export function kstDateTime(instant: string | null): string {
  if (instant === null) return UNKNOWN;
  const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  const time = `${String(zoned.hour).padStart(2, '0')}:${String(zoned.minute).padStart(2, '0')}`;
  return `${zoned.toPlainDate().toString()}(${WEEKDAYS[zoned.dayOfWeek - 1]}) ${time}`;
}

const PHASE_WORD: Readonly<Record<Phase, string>> = {
  'before-open': '개찰 전',
  waiting: '명단 대기',
  awarded: '개찰 끝',
  failed: '유찰',
  unknown: '개찰 끝'
};

/** 하한율 문자열의 뒤 0을 걷는다. "90.000" → "90". 낙찰 조건 문장 안에서만 쓴다. */
function floorRateText(value: string): string {
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

/**
 * 낙찰방식은 eaT 글 그대로 둔다. eaT 코드 라벨은 하한율 자리를 `[]`로 비워 보내므로(예정가격의 []%이상 …) 그 자리만 이 공고의
 * 하한율로 채운다. 하한율을 모르면 빈자리를 그대로 두지 않고 글을 내지 않는다.
 */
export function awardRuleText(auction: AuctionV1Response): string | null {
  const label = auction.terms?.awardMethod?.label ?? null;
  if (label === null) return null;
  if (!label.includes('[]')) return label;
  const floorRate = auction.terms?.floorRate?.value ?? null;
  if (floorRate === null) return null;
  return label.replace('[]', floorRateText(floorRate)).replace(/%이상/g, '% 이상');
}

export function presentHead(auction: AuctionV1Response, outcome: AuctionOutcome): DetailHead {
  const at = auction.schedule.openedAt ?? auction.schedule.deadlineAt;
  return {
    organization: auction.organization?.name ?? '학교 이름 모름',
    title: auction.identity.title,
    phaseText: `${PHASE_WORD[outcome.phase]} · ${kstDateTime(at)}`
  };
}

function rateCell(key: 'winning' | 'floor', label: string, rate: string | null): ResultCell {
  return {
    key,
    label,
    value: rate === null ? UNKNOWN : `${shownRate(rate)}%`,
    sub: null,
    tone: key === 'winning' && rate !== null ? 'brand' : 'plain'
  };
}

function belowCell(outcome: AuctionOutcome): ResultCell | null {
  const entries = outcome.entries;
  if (entries === null) return null;
  const below = entries.filter((entry) => entry.state === 'below').length;
  const above = entries.filter((entry) => entry.state === 'above' || entry.state === 'won').length;
  return {
    key: 'below',
    label: '하한미달',
    value: formatCount(below, '곳'),
    sub: `참여 ${formatCount(entries.length, '곳')} · 하한 위 ${formatCount(above, '곳')}`,
    tone: below > 0 ? 'danger' : 'plain'
  };
}

function cellsOf(outcome: AuctionOutcome): ResultCell[] {
  if (outcome.phase === 'before-open')
    return [{ key: 'pending', label: '하한선 · 명단', value: '개찰 뒤', sub: null, tone: 'plain' }];
  if (outcome.phase === 'waiting')
    return [{ key: 'pending', label: '명단', value: '명단 대기', sub: null, tone: 'plain' }];
  const winner: ResultCell = {
    key: 'winner',
    label: '낙찰 업체',
    value:
      outcome.phase === 'failed'
        ? '유찰'
        : outcome.phase === 'unknown'
          ? '결과 모름'
          : (outcome.winnerName ?? UNKNOWN),
    sub: null,
    tone: 'plain'
  };
  const below = belowCell(outcome);
  return [
    winner,
    ...(outcome.phase === 'awarded' ? [rateCell('winning', '낙찰 값', outcome.winning)] : []),
    rateCell('floor', '하한선', outcome.floor),
    ...(below === null ? [] : [below])
  ];
}

export function presentFacts(auction: AuctionV1Response, outcome: AuctionOutcome): FactsView {
  const floorRate = auction.terms?.floorRate?.value ?? null;
  return {
    cells: cellsOf(outcome),
    facts: [
      { label: '마감', value: kstDateTime(auction.schedule.deadlineAt) },
      { label: '개찰', value: kstDateTime(auction.schedule.openedAt) },
      { label: '기초금액', value: moneyText(auction.pricing.baseAmount.amount) },
      { label: '하한율', value: floorRate === null ? UNKNOWN : `${floorRate}%` },
      { label: '품목', value: auction.classification?.itemLabel ?? UNKNOWN },
      { label: '공고번호', value: auction.identity.displayBidNumber ?? UNKNOWN }
    ],
    awardRule: awardRuleText(auction)
  };
}
