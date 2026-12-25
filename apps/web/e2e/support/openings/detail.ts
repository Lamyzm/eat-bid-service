/** 전국 개찰에서 공고를 눌러 연 상세가 읽는 응답이다. 목록과 같은 원천 줄에서 만들어 학교·기초금액·하한율이 이어진다. 제품 코드는 import하지 않는다. */
import { auctionV1Operations, type AuctionV1Response } from '@eatbid/contracts/api/v1/auctions';

import {
  FIXTURE_SIDOS,
  sidoId,
  sidoReference,
  sigunguId,
  sigunguReference
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import { noticesOn, plannedDayOf } from './notices';

const { find } = auctionV1Operations;
const HEAD = find.openApiPath.replace('{auctionId}', '');
const HOUR = 3_600_000;

const before = (instant: string, hours: number) =>
  new Date(Date.parse(instant) - hours * HOUR).toISOString().replace('.000Z', 'Z');

export function openingAuctionResponse(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  if (request.method !== 'GET' || !pathname.startsWith(HEAD)) return undefined;
  const auctionId = pathname.slice(HEAD.length);
  const planned = /^\d{7}$/u.test(auctionId) ? plannedDayOf(auctionId) : undefined;
  // 공고 상세는 계정 없이 읽는다. 학교와 금액은 어느 계정에서나 같다.
  const source = planned && noticesOn(planned, []).find((notice) => notice.auctionId === auctionId);
  if (!source) return undefined;
  const sido = FIXTURE_SIDOS.find(({ code }) => sidoId(code) === source.sidoId);
  const sigungu = sido?.sigungus.find(([code]) => sigunguId(code) === source.sigunguId);
  const body: AuctionV1Response = {
    identity: {
      auctionId,
      revisionId: auctionId,
      externalBidId: `fixture-${auctionId}`,
      displayBidNumber: null,
      title: source.title,
      status: source.state === 'awarded' ? '낙찰' : '유찰'
    },
    organization: { organizationId: '3101', name: source.school, type: 'school' },
    schedule: {
      announcedAt: before(source.openedAt, 120),
      deadlineAt: before(source.openedAt, 1),
      openedAt: source.openedAt
    },
    pricing: { baseAmount: { amount: `${source.base}.00`, currency: 'KRW' }, plannedAmount: null },
    provenance: {
      sourceSystem: 'eat',
      observationId: auctionId,
      normalizedRecordId: auctionId,
      contentSha256: 'a'.repeat(64)
    },
    terms: {
      floorRate:
        source.floorRate === null ? null : { value: source.floorRate, unit: 'percentage-points' },
      awardMethod: { codeValueId: '31', code: '003', scheme: 'eat:award-method', label: '적격심사' }
    },
    location: {
      sido: sido === undefined ? null : sidoReference(sido),
      sigungu: sigungu === undefined ? null : sigunguReference(sigungu)
    },
    classification: { itemLabel: source.itemLabel },
    participation: null,
    latestObservation: { state: 'reflected' }
  };
  return Response.json(find.successResponses[200].schema.parse(body));
}
