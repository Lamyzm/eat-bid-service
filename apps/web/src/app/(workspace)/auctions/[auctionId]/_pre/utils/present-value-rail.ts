/**
 * @module 책임: 사업장 목록과 공고 값 칸 응답(`getMyAuctionBidValues`)을 오른쪽 값 칸 표시 모델로 옮기고, 계산 시각을 `어제 21:10 계산` 꼴로
 * 쓴다. 값 칸 갈래는 값 칸 entity의 `presentBidValue`가 서버 union과 1:1로 옮긴다.
 */
import type {
  BusinessValueModelsWire,
  MyAuctionBidValuesV1Response
} from '@eatbid/contracts/api/v1/me';
import {
  valueModelSelectionReasonText,
  valueModelsBasisText,
  valueModelsSummaryText,
  valueModelWinsText,
  valueModelWords
} from '@eatbid/state-words';
import { Temporal } from '@eatbid/domain';

import { presentBidValue } from '@/entities/bid-value-cell/utils/present-bid-value';
import { producingModelName } from '@/entities/bid-value-cell/utils/present-value-model';
import { formatBidValuePercent } from '@/shared/lib/number-format';

import {
  kstClock,
  kstDate,
  kstMonthDay
} from '@/app/(workspace)/auctions/[auctionId]/_utils/kst-time';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { RailBusiness, RailModels, ValueRailView } from './value-rail-view';

/** 계산 시각 글이다. 오늘·어제는 낱말로, 그 앞은 날짜로 쓴다. */
export function computedText(computedAt: string, asOf: string): string {
  const day = Temporal.PlainDate.from(kstDate(computedAt));
  const today = Temporal.PlainDate.from(kstDate(asOf));
  const days = today.since(day).days;
  const when = days === 0 ? '오늘' : days === 1 ? '어제' : kstMonthDay(computedAt);
  return `${when} ${kstClock(computedAt)} 계산`;
}

export function presentValueRail(
  businesses: readonly BusinessRef[],
  values: MyAuctionBidValuesV1Response
): ValueRailView {
  if (businesses.length === 0) return { kind: 'no-business' };
  if (values.state === 'not-open') return { kind: 'closed' };
  const cells = new Map(values.cells.map((entry) => [entry.registeredBusinessId, entry.cell]));
  const models = new Map(
    (values.valueModels ?? []).map((entry) => [entry.registeredBusinessId, entry])
  );
  const rows: RailBusiness[] = businesses.flatMap((business) => {
    const cell = cells.get(business.businessId);
    const wire = models.get(business.businessId);
    return cell === undefined
      ? []
      : [
          {
            businessId: business.businessId,
            name: business.name,
            cell: presentBidValue(cell),
            models: wire === undefined ? null : presentRailModels(wire),
            producingModel: producingModelName(cell, wire)
          }
        ];
  });
  return {
    kind: 'values',
    // 값이 나오는 사업장을 먼저 둔다. 같은 무리 안은 등록 순서다.
    businesses: rows.toSorted(
      (left, right) => Number(right.cell.kind === 'value') - Number(left.cell.kind === 'value')
    ),
    computedText: values.computedAt === null ? null : computedText(values.computedAt, values.asOf)
  };
}

/** 모델 줄은 서버가 보낸 등록부 순서(K2·V6·B0) 그대로다. 순위로 줄을 바꾸지 않는다(조언으로 읽히지 않게). */
export function presentRailModels(wire: BusinessValueModelsWire): RailModels {
  const { selection } = wire;
  return {
    selectedName: valueModelWords(selection.modelId).name,
    reasonText: valueModelSelectionReasonText({ selection, models: wire.models }),
    summaryText: valueModelsSummaryText(
      wire.models.length,
      selection.windowFrom,
      selection.windowTo
    ),
    basisText: valueModelsBasisText(wire.windowAuctions),
    lines: wire.models.map((line) => {
      const words = valueModelWords(line.modelId);
      return {
        modelId: line.modelId,
        name: words.name,
        description: words.description,
        valueText:
          line.value === null ? null : formatBidValuePercent(line.value.baseRelativeRate.value),
        winsText: valueModelWinsText(line.windowWins),
        selected: line.modelId === selection.modelId
      };
    })
  };
}
