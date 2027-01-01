/**
 * @module 책임: 공고 상세의 전체 기간(#1547)이 읽는 두 조회 — 학교의 처음 공고부터의 낙찰과 하한, 내 사업장마다 넣은 값 — 을 지어낸 자료(`world.ts`)로 답하는 브라우저
 * 시험 전용 응답기다. 제품 코드는 import하지 않는다.
 */
import {
  myOrganizationBidsV1ResponseSchema,
  organizationRoundHistoryV1ResponseSchema
} from '@eatbid/contracts/api/v1/organizations';

import { businessesFor } from '../my-businesses-fixture';
import { kstAt, minutesFromNow, roundsOf, winnerOf, type Round } from './world';

const percent = (value: number) =>
  ({ value: value.toFixed(4), unit: 'percentage-points' }) as const;
/** 개찰한 지 20분이 지난 공고까지다. */
const openedBefore = () => minutesFromNow(-20);

function entriesOf(organizationId: string): readonly Round[] {
  return roundsOf(organizationId).filter(({ openedAt }) => openedAt < openedBefore());
}

export function roundHistoryResponse(organizationId: string, url: URL): Response {
  const items = url.searchParams.getAll('items');
  const rounds = entriesOf(organizationId).filter(
    (round) => items.length === 0 || round.items.some((item) => items.includes(item))
  );
  return Response.json(
    organizationRoundHistoryV1ResponseSchema.parse({
      rounds: rounds.map((round) => {
        const winner = round.bids.length > 1 ? winnerOf(round) : null;
        return {
          auctionId: round.id,
          openedAt: round.openedAt,
          winning: winner === null ? null : percent(winner.rate),
          floor: percent(round.floor)
        };
      }),
      meta: {
        asOf: minutesFromNow(0),
        openedBefore: openedBefore(),
        lineage: {
          buildId: '88',
          sourceReleaseId: null,
          calcVersion: 'round-v3',
          computedAt: minutesFromNow(-40),
          coverage: null,
          regionScheme: null
        },
        sampleCount: rounds.length,
        collected: null
      }
    })
  );
}

export function ownBidsResponse(organizationId: string, request: Request): Response {
  const rounds = entriesOf(organizationId);
  return Response.json(
    myOrganizationBidsV1ResponseSchema.parse({
      businesses: businessesFor(request).businesses.map(({ businessId, supplier }) => {
        const party = supplier.kind === 'linked' ? supplier.supplierPartyId : null;
        const bids = rounds.flatMap(({ id, bids: entered }) => {
          const own = entered.find((bid) => bid.party === party);
          return own === undefined ? [] : [{ auctionId: id, rate: percent(own.rate) }];
        });
        return { businessId, linked: party !== null, bids, sampleCount: bids.length };
      }),
      meta: {
        asOf: kstAt(0),
        openedBefore: openedBefore(),
        roundSummaryBuildId: '88'
      }
    })
  );
}
