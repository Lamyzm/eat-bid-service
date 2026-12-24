/** 원천 줄에서 새 공고와 결과가 섞인 목록 응답을 만든다. 묶음·쪽·묶음의 나머지를 자르는 규칙은 계약(`listIntakeFeed`)의 말과 같다. */
import {
  intakeFeedGroupRows,
  intakeFeedPageInstants,
  intakeFeedPreviewRows,
  type IntakeFeedGroup,
  type IntakeFeedQuery,
  type IntakeFeedV1Response
} from '@eatbid/contracts/api/v1/intake';

import { isIn, type NationalRows } from './regions';
import type { NoticeSource, ResultSource } from './source';

type Kind = IntakeFeedGroup['kind'];
type Tagged =
  | { readonly kind: 'notices'; readonly row: NoticeSource }
  | { readonly kind: 'results'; readonly row: ResultSource };

const KINDS: readonly Kind[] = ['notices', 'results'];

function commonOf(row: NoticeSource | ResultSource) {
  const { auctionAttemptId, organization, title, region, baseAmount, itemLabel } = row;
  return { auctionAttemptId, organization, title, region, baseAmount, itemLabel };
}

function groupOf(kind: Kind, arrivedAt: string, count: number, rows: readonly Tagged[]) {
  return {
    kind,
    arrivedAt,
    count,
    rows: rows.map((entry) =>
      entry.kind === 'notices'
        ? {
            ...commonOf(entry.row),
            closesAt: entry.row.closesAt,
            opensAt: entry.row.opensAt
          }
        : {
            ...commonOf(entry.row),
            openedAt: entry.row.openedAt,
            winner: entry.row.winner,
            awardedBidRate: entry.row.awardedBidRate,
            listCount: entry.row.listCount
          }
    )
  } as IntakeFeedGroup;
}

export function feedOf(
  { notices, results }: NationalRows,
  { kind, sido, sigungu, before, group, after }: IntakeFeedQuery
): Pick<IntakeFeedV1Response, 'groups' | 'total' | 'before'> {
  const all: readonly Tagged[] = [
    ...notices.map((row) => ({ kind: 'notices' as const, row })),
    ...results.map((row) => ({ kind: 'results' as const, row }))
  ];
  const found = all
    .filter(
      (entry) =>
        (kind === undefined || entry.kind === kind) &&
        isIn(entry.row.region, {
          ...(sido === undefined ? {} : { sido }),
          ...(sigungu === undefined ? {} : { sigungus: sigungu })
        })
    )
    .toSorted(
      (left, right) => Number(right.row.auctionAttemptId) - Number(left.row.auctionAttemptId)
    );
  const rowsAt = (each: Kind, arrivedAt: string) =>
    found.filter((entry) => entry.kind === each && entry.row.arrivedAt === arrivedAt);

  if (group !== undefined && kind !== undefined) {
    const rows = rowsAt(kind, group);
    const rest = rows.filter(
      ({ row }) => after === undefined || Number(row.auctionAttemptId) < Number(after)
    );
    return {
      total: found.length,
      before: null,
      groups:
        rows.length === 0
          ? []
          : [groupOf(kind, group, rows.length, rest.slice(0, intakeFeedGroupRows))]
    };
  }

  const instants = [...new Set(found.map(({ row }) => row.arrivedAt))]
    .toSorted()
    .toReversed()
    .filter((instant) => before === undefined || instant < before);
  const page = instants.slice(0, intakeFeedPageInstants);
  return {
    total: found.length,
    before: instants.length > page.length ? (page.at(-1) ?? null) : null,
    groups: page.flatMap((arrivedAt) =>
      KINDS.flatMap((each) => {
        const rows = rowsAt(each, arrivedAt);
        return rows.length === 0
          ? []
          : [groupOf(each, arrivedAt, rows.length, rows.slice(0, intakeFeedPreviewRows))];
      })
    )
  };
}
