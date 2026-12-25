/**
 * @module 책임: 이미 넣었거나 마감된 공고의 맨 위 판(내 값, 명단 나오기 전, 개찰 결과)이 보일 글과 숫자를 패널 공고 기록에서 정하는 규칙을
 * 소유한다(PDR-0023, #1390). 결과 낱말은 사이트 결과 화면과 같고, 낙찰 여부와 등수는 서버 판정을 그대로 쓴다.
 */
import type { MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';

import { CLOSED_NO_VALUE_TITLE } from './no-value';
import { resultTrack, type ResultTrack } from './result-track';
import { formatWon } from './value-format';
import { fixedRate, valueGap, type RatedAmount } from './value-gap';

type Opened = Extract<MyPanelNoticeV1Response, { state: 'opened' }>;
type Waiting = Extract<MyPanelNoticeV1Response, { state: 'waiting' }>;
type ValueWire = NonNullable<Opened['floor']>;
type FirmWire = NonNullable<Opened['winner']>;

/** 이 사업장이 넣은 값이다. eaT가 투찰을 받았다고 한 뒤부터 쓴다 — 금액 칸에 넣은 것은 아직 투찰이 아니다. */
export interface MineBody {
  readonly kind: 'mine';
  readonly tag: '넣음' | '명단 나오기 전';
  readonly percent: string;
  readonly won: string;
  /** eatbid 값과 맞댄 두 줄이다. eatbid 값이 없으면 까닭 한 줄이고, 모르면 null이다. */
  readonly versus: { readonly title: string; readonly gap: string | null } | null;
}

/** 마감됐고 넣은 기록이 없는 공고의 eatbid 값이다. 넣기 단추가 없다. */
export interface ClosedBody {
  readonly kind: 'closed';
  readonly label: EatbidLabel;
  readonly percent: string;
  readonly won: string;
}

export interface ResultBody {
  readonly kind: 'result';
  /** 안 넣은 공고의 결과는 회색이다. 파랑은 내 투찰에만 쓴다. */
  readonly tone: 'blue' | 'grey';
  readonly tag: { readonly text: string; readonly won: boolean } | null;
  /** `6`과 `등`처럼 숫자와 단위이거나, `유찰`처럼 말 하나(단위 null)다. */
  readonly big: { readonly text: string; readonly unit: string | null };
  readonly caption: string | null;
  readonly track: ResultTrack | null;
}

/** 이 계정에 보인 값은 `eatbid 값`, 마감 뒤에 고른 값은 `eatbid 추천`이다. 보인 적 없는 값을 준 값이라고 말하지 않는다. */
type EatbidLabel = 'eatbid 값' | 'eatbid 추천';

const ratedOf = (value: ValueWire): RatedAmount => ({ rate: value.rate.value, amount: value.amount.amount });

const joined = (parts: readonly (string | null)[]): string => parts.filter((part) => part !== null).join(', ');

/** `내 값이 0.956%p, 37,865원 높아요`다. */
function versusMine(mine: RatedAmount, ours: RatedAmount): string {
  const gap = valueGap(mine, ours);
  if (gap.side === 'same') return '내 값과 같아요';
  return `내 값이 ${joined([gap.points, gap.won])} ${gap.side === 'above' ? '높아요' : '낮아요'}`;
}

/**
 * eatbid 값과 넣은 값을 맞댄다. 두 값의 %는 같은 기초금액에서 나온 것이어야 한다. `percent`는 부르는 쪽이 정한다 — 마감 전에는 옆에 보이는 eaT 투찰률
 * 표시와 같은 글자, 마감 뒤에는 결과 화면과 같은 소수 셋째 자리다.
 */
export function mineBody(
  tag: MineBody['tag'],
  mine: RatedAmount,
  percent: string,
  ours: { readonly label: EatbidLabel; readonly value: RatedAmount; readonly percent: string } | { readonly reason: string } | null,
): MineBody {
  return {
    kind: 'mine',
    tag,
    percent,
    won: formatWon(mine.amount),
    versus: ours === null ? null
      : 'reason' in ours ? { title: ours.reason, gap: null }
        : { title: `${ours.label} ${ours.percent}%`, gap: versusMine(mine, ours.value) },
  };
}

/** 마감했고 명단이 아직 없는 공고다. 넣은 금액은 서버가 가진 관측을 먼저 쓰고, 없으면 지금 eaT 화면에서 읽은 것을 쓴다. */
export function waitingBody(notice: Waiting, seen: RatedAmount | null): MineBody | ClosedBody | null {
  const { eatbid } = notice;
  const label: EatbidLabel = eatbid.state === 'value' && eatbid.basis === 'served-before-close' ? 'eatbid 값' : 'eatbid 추천';
  const ours = eatbid.state === 'value'
    ? { label, value: ratedOf(eatbid.value), percent: fixedRate(eatbid.value.rate.value) }
    : { reason: CLOSED_NO_VALUE_TITLE };
  const mine = notice.bid === null ? seen : ratedOf(notice.bid);
  if (mine !== null) return mineBody('명단 나오기 전', mine, fixedRate(mine.rate), ours);
  return 'reason' in ours ? null : { kind: 'closed', label, percent: ours.percent, won: formatWon(ours.value.amount) };
}

/** `라마식품보다 0.800%p 높았어요`다. 둘 가운데 하나라도 값을 모르면 null이다. */
function versusFirm(mine: ValueWire | null, firm: FirmWire | null, role: string): string | null {
  if (mine === null || firm?.value == null) return null;
  const gap = valueGap(ratedOf(mine), ratedOf(firm.value));
  if (gap.side === 'same') return `${role}와 금액이 같아요`;
  return `${firm.name ?? role}보다 ${gap.points ?? gap.won} ${gap.side === 'above' ? '높았어요' : '낮았어요'}`;
}

const mineLine = (value: ValueWire | null): string | null => (value === null ? null : `내 값 ${fixedRate(value.rate.value)}%`);

function ownHeadline(notice: Opened, own: NonNullable<Opened['own']>): Pick<ResultBody, 'tag' | 'big' | 'caption'> {
  const word = (text: string, caption: string | null) => ({ tag: null, big: { text, unit: null }, caption });
  switch (own.result) {
    case 'won':
      return {
        tag: { text: '낙찰', won: true },
        big: { text: String(own.place ?? 1), unit: '등' },
        caption: versusFirm(own.value, notice.runnerUp, '2등 업체') ?? mineLine(own.value),
      };
    case 'above-floor': {
      const caption = versusFirm(own.value, notice.winner, '낙찰 업체') ?? mineLine(own.value);
      return own.place === null ? word('하한 위', caption) : { tag: null, big: { text: String(own.place), unit: '등' }, caption };
    }
    case 'below-floor': {
      const gap = own.value === null || notice.floor === null ? null : valueGap(ratedOf(own.value), ratedOf(notice.floor));
      return word('하한미달', gap === null ? mineLine(own.value) : `하한보다 ${gap.points ?? gap.won} 아래`);
    }
    case 'failed': return word('유찰', mineLine(own.value));
    default: return word('결과 모름', mineLine(own.value));
  }
}

/** 안 넣은 공고는 낙찰 업체와 그 값을 크게 보인다. */
function othersHeadline(notice: Opened): Pick<ResultBody, 'tag' | 'big' | 'caption'> {
  const tag = { text: '안 넣음', won: false };
  if (notice.outcome === 'failed') return { tag, big: { text: '유찰', unit: null }, caption: null };
  const { winner } = notice;
  if (notice.outcome === 'undetermined' || winner === null) return { tag, big: { text: '결과 모름', unit: null }, caption: null };
  const name = winner.name ?? '업체 이름 모름';
  return winner.value === null
    ? { tag, big: { text: '낙찰', unit: null }, caption: name }
    : { tag, big: { text: fixedRate(winner.value.rate.value), unit: '%' }, caption: `${name} 낙찰` };
}

/** `seen`은 지금 eaT 화면에서 읽은 넣은 금액이다. 우리 명단에 이 사업장이 없어도 eaT가 투찰을 가졌으면 안 넣었다고 말하지 않는다. */
export function resultBody(notice: Opened, seen: RatedAmount | null = null): ResultBody {
  const headline = notice.own !== null ? ownHeadline(notice, notice.own)
    : seen !== null ? { tag: null, big: { text: '결과 모름', unit: null }, caption: `내 값 ${fixedRate(seen.rate)}%` }
      : othersHeadline(notice);
  return { kind: 'result', tone: notice.own === null && seen === null ? 'grey' : 'blue', ...headline, track: resultTrack(notice) };
}

/** `27곳, 하한미달 4곳`이다. 하한미달 수를 모르면 참여 업체 수만 쓴다. */
export function biddersText(notice: Opened): string {
  return joined([`${notice.bidderCount}곳`, notice.belowFloorCount === null ? null : `하한미달 ${notice.belowFloorCount}곳`]);
}
