/**
 * @module 책임: 목록을 나누는 기준을 화면의 글로 바꾼다 — 묶음마다의 기준, 빼 두는 까닭, 계산한 때. 기준의 숫자와 지역은 모두 응답에서
 * 온다. 저장소가 공개라 코드에는 적지 않는다(ADR 0157, #1676).
 */
import type {
  OperatorFirmListRule,
  OperatorFirmListV1Response,
  OperatorFirmSetAsideReason
} from '@/api/operator';
import type { CountedPeriod } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import type { FirmGroup } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { ratioToPercent } from '@/entities/area-figure/utils/area-figure';
import { withJosa } from '@/shared/lib/josa';
import { dateText, kstDayOf, sinceText } from '@/shared/lib/kst-text';
import { groupDigits } from '@/shared/lib/number-format';

import { awaitsRecount, groupingOf } from './find-view';

export const GROUP_NAME: Readonly<Record<FirmGroup, string>> = {
  both: '많이 넣고 낙찰은 적은 업체',
  many: '많이 넣는 업체',
  few: '낙찰이 적은 업체',
  all: '모든 업체'
};

/** `72.5000` → `72.5`, `3.0` → `3`. 기준은 적은 대로 읽히게 뜻 없는 0을 뗀다. */
function trimmed(decimal: string): string {
  return decimal.includes('.') ? decimal.replace(/\.?0+$/u, '') : decimal;
}

/** `0.725000` → `72.5%`. */
export function sharePercentText(ratio: string): string {
  return `${trimmed(ratioToPercent(ratio))}%`;
}

export function groupRuleText(group: FirmGroup, rule: OperatorFirmListRule): string {
  const many = `투찰 ${groupDigits(rule.minimumBidCount)}건 이상`;
  const few = `낙찰은 평균의 ${sharePercentText(rule.awardShareBelow.value)} 미만`;
  switch (group) {
    case 'both':
      return `${many}, ${few}`;
    case 'many':
      return many;
    case 'few':
      return `참여 업체 평균 ${trimmed(rule.minimumAverageAwardCount)}건 이상, ${few}`;
    case 'all':
      return '목록에서 뺀 업체는 세지 않아요';
  }
}

/** 묶음 옆에 적는 글이다. 나눌 수 없는 묶음이 있으면 그 까닭을 함께 적는다. */
export function groupNote(response: OperatorFirmListV1Response, group: FirmGroup): string {
  const { rule } = response;
  if (rule === null) return '업체를 나누는 기준을 아직 정하지 않아 전체 업체를 보여 줘요';
  const text = groupRuleText(group, rule);
  if (groupingOf(response) === 'few-uncounted') {
    return `${text}. 낙찰이 적은 업체는 높은 투찰 건수를 계산한 뒤에 고를 수 있어요`;
  }
  return awaitsRecount(response) && (group === 'both' || group === 'few')
    ? `${text}. 새로 바꾼 높은 투찰 기준은 다음 계산부터 반영돼요`
    : text;
}

/** 까닭 하나를 부르는 세 가지 말이다. 서랍의 켜고 끄기, 다시 보이게 한 조건, 업체 줄의 표시에 쓴다. */
export interface SetAsideText {
  readonly hide: string;
  readonly show: string;
  readonly mark: string;
}

/** 기준의 지역이 많으면 이름을 둘만 적는다. 이름이 길면 켜고 끄는 단추가 여러 줄이 된다. */
function excludedAreaText(rule: OperatorFirmListRule | null, names: ReadonlyMap<string, string>) {
  const areas = (rule?.excludedAreaCodeValueIds ?? []).flatMap((id) => names.get(id) ?? []);
  const shown = areas.slice(0, 2).join('·');
  return areas.length > 2 ? `${shown} 외 ${areas.length - 2}곳` : shown;
}

export function setAsideText(
  reason: OperatorFirmSetAsideReason,
  rule: OperatorFirmListRule | null,
  names: ReadonlyMap<string, string>
): SetAsideText {
  switch (reason) {
    case 'customer':
      return textOf('우리 고객', '우리 고객');
    case 'declined':
      return textOf('전화하지 않을 업체', '전화하지 않을 업체');
    case 'inactive': {
      const days = `최근 ${groupDigits(rule?.activeWithinDays ?? 0)}일 투찰`;
      return textOf(`${days}이 없는 업체`, `${days} 없음`);
    }
    case 'few-recommendable': {
      const few = `추천이 나오는 공고가 ${sharePercentText(rule?.recommendableShareBelow?.value ?? '0')} 미만`;
      return textOf(`${few}인 업체`, few);
    }
    case 'excluded-area': {
      const main = `${withJosa(excludedAreaText(rule, names), '이/가')} 주 지역`;
      return textOf(`${main}인 업체`, main);
    }
    case 'occupied-seat':
      return textOf('고객이 있는 지역·품목에만 넣는 업체', '고객이 있는 지역·품목에만 넣음');
  }
}

function textOf(noun: string, mark: string): SetAsideText {
  return { hide: `${noun} 빼기`, show: `${noun}도 보기`, mark };
}

/** 표의 `추천이 나오는 공고 비율`이 무엇의 몇 퍼센트인지다. 추천은 계약한 지역의 공고에만 나오지만 계약할 지역은 아직 정해지지 않아 모든 지역의 공고를 센다. `periodName`은 `2026년`이나 `12달`이다. */
export function recommendableText(periodName: string): string {
  return `추천이 나오는 공고 비율은 ${periodName} 투찰 가운데 하한율 90% 공고의 비율이에요. 모든 지역의 공고를 함께 셌어요`;
}

/** 판 아래에 적는 세는 기간과 계산한 때다. */
export function countedText(
  period: CountedPeriod,
  computedAt: string | null,
  asOf: string
): string {
  const { fromKst, throughKst } = period;
  const sameYear = fromKst.slice(0, 4) === throughKst.slice(0, 4);
  const from = `${fromKst.slice(0, 4)}년 ${dateText(fromKst)}`;
  const through = sameYear
    ? dateText(throughKst)
    : `${throughKst.slice(0, 4)}년 ${dateText(throughKst)}`;
  const range = `${from}~${through} 개찰 결과`;
  if (computedAt === null) return `${range}예요`;
  const day = kstDayOf(computedAt) === kstDayOf(asOf) ? '오늘 ' : '';
  return `${range}로 ${day}${sinceText(computedAt, asOf)}에 계산했어요`;
}
