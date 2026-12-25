/**
 * 공고 하나의 명단과 예비가격 추첨 응답을 하루 화면과 같은 원천 줄에서 만든다(#1294). 업체마다 번호 두 개를 고르고, 가장 많이 고른 네 번호의 평균이 그 공고의
 * 예정가격이 되게 후보 금액을 정한다. 제품 코드는 import하지 않는다.
 */
import {
  auctionV1Operations,
  type AuctionRosterV1Response
} from '@eatbid/contracts/api/v1/auctions';

import {
  noticesOn,
  plannedDayOf,
  randomFrom,
  type MySupplier,
  type OpeningBid,
  type OpeningNoticeSource
} from './notices';

type Draw = NonNullable<AuctionRosterV1Response['draw']>;

const BALLS = 15;
const DRAWN = 4;
const { roster: operation } = auctionV1Operations;
const [HEAD, TAIL] = operation.openApiPath.split('{auctionId}') as [string, string];
const money = (won: number) => ({ amount: `${won}.00`, currency: 'KRW' as const });
const status = (won: boolean) =>
  won
    ? { codeValueId: '2', code: '001', scheme: 'eat:bid-status', label: '낙찰' }
    : { codeValueId: '3', code: '005', scheme: 'eat:bid-status', label: '낙찰실패' };
const WITHDRAWN = { codeValueId: '41', code: '002', scheme: 'eat:bid-withdrawal', label: '철회' };
/** 원천 계산 금액의 자리표시자다. 넣은 금액과 같게 두면 화면이 잘못 읽어도 드러나지 않는다(ADR 0041). */
const PLACEHOLDER = { amount: '10000000043768.00', currency: 'KRW' as const };

export function openingRosterResponse(
  request: Request,
  mine: readonly MySupplier[]
): Response | undefined {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith(HEAD) || !pathname.endsWith(TAIL)) return undefined;
  const auctionId = pathname.slice(HEAD.length, -TAIL.length);
  const planned = /^\d{7}$/u.test(auctionId) ? plannedDayOf(auctionId) : undefined;
  const source = planned && noticesOn(planned, mine).find((entry) => entry.auctionId === auctionId);
  if (!source) return undefined;
  return Response.json(
    operation.successResponses[200].schema.parse(
      rosterOf(source, searchParams.getAll('include').includes('draw'))
    )
  );
}

function rosterOf(source: OpeningNoticeSource, withDraw: boolean): AuctionRosterV1Response {
  const { auctionId, bids, winner, planned, floorWon } = source;
  const picks = picksOf(source);
  const ranked = bids.filter(
    (bid) => bid.withdrawn !== true && (floorWon === null || bid.won >= floorWon)
  );
  return {
    auctionId,
    revisionId: auctionId,
    state: bids.length === 0 ? 'not-observed' : 'observed',
    rows: bids.map((bid, index) => ({
      submissionId: `${auctionId}${String(index).padStart(3, '0')}`,
      rosterOrdinal: index,
      supplier: {
        supplierPartyId: bid.supplierPartyId,
        sourceSupplierAccountId: bid.supplierPartyId,
        name: bid.name
      },
      sourceCalculatedAmount: PLACEHOLDER,
      submittedAmount: money(bid.won),
      bidRate: rateOf(bid, planned),
      rank: ranked.includes(bid) ? ranked.indexOf(bid) + 1 : null,
      submittedAt: bid.submittedAt,
      sourceStatus: status(bid === winner),
      withdrawal: bid.withdrawn === true ? WITHDRAWN : null,
      ...(withDraw
        ? {
            drawNumbers: (picks[index] ?? []).map((ball) => String(ball + 1)),
            belowFloor: floorWon === null ? null : bid.won < floorWon
          }
        : {})
    })),
    award:
      winner === null
        ? null
        : {
            rosterOrdinal: bids.indexOf(winner),
            sourceCalculatedAmount: PLACEHOLDER,
            bidRate: rateOf(winner, planned),
            secondRate: null
          },
    ...(withDraw ? { draw: drawOf(source, picks) } : {}),
    meta: {
      rowCount: bids.length,
      sourceRosterSize: bids.length,
      observedAt: source.openedAt,
      provenance: {
        sourceSystem: 'eat',
        observationId: auctionId,
        normalizedRecordId: auctionId,
        contentSha256: 'c'.repeat(64)
      }
    }
  };
}

const rateOf = ({ won }: OpeningBid, planned: number) => ({
  value: ((won / planned) * 100).toFixed(3),
  unit: 'percentage-points' as const
});

/** 업체마다 고른 번호 둘이다(0부터). */
function picksOf({ auctionId, bids, scene }: OpeningNoticeSource): readonly (readonly number[])[] {
  const random = randomFrom(Number(auctionId) * 7);
  // 아무도 고르지 않은 번호가 뽑히려면 업체들이 세 번호에만 몰려야 한다.
  const balls = scene === 'unpicked-ball' ? 3 : BALLS;
  return bids.map(() => {
    const first = Math.floor(random() * balls);
    return [first, (first + 1 + Math.floor(random() * (balls - 1))) % balls];
  });
}

function drawOf(
  { auctionId, base, planned, floorWon, bids, scene }: OpeningNoticeSource,
  picks: readonly (readonly number[])[]
): Draw {
  if (bids.length === 0) return { state: 'pending' };
  const published = {
    plannedAmount: money(planned),
    floor:
      floorWon === null
        ? null
        : {
            rate: {
              value: ((floorWon / base) * 100).toFixed(4),
              unit: 'percentage-points' as const
            },
            amount: money(floorWon)
          }
  };
  if (scene === 'no-candidates') return { ...published, state: 'not-observed' };
  const random = randomFrom(Number(auctionId) * 11);
  const counts = Array.from(
    { length: BALLS },
    (_, ball) => picks.filter((pair) => pair.includes(ball)).length
  );
  const drawn = counts
    .map((count, ball) => ({ count, ball }))
    .toSorted((left, right) => right.count - left.count || left.ball - right.ball)
    .slice(0, DRAWN)
    .map(({ ball }) => ball);
  const [near, far] = [0.002 + random() * 0.006, 0.01 + random() * 0.01];
  const apart = [near, -near, far, -far].map((share) => Math.round(planned + share * base));
  return {
    ...published,
    state: 'observed',
    candidates: counts.map((_, ball) => {
      const place = drawn.indexOf(ball);
      const won = place < 0 ? Math.round(base * (0.97 + random() * 0.06)) : apart[place]!;
      return {
        sequence: String(ball + 1),
        ratio: { value: (won / base).toFixed(6), unit: 'ratio' as const },
        amount: money(won),
        selected: place >= 0
      };
    })
  };
}
