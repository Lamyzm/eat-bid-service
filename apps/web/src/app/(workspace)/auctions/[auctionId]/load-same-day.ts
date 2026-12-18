/**
 * @module 책임: 공고 상세 로더가 판 하나를 위해 부르는 곁 조회 — 같은 날 이 학교 열린 공고 줄과 같은 날 공고의 품목 — 와 판 하나만 비우는 실패
 * 규칙을 소유한다. 조회 함수는 로더가 주입한다.
 */
import type { AuctionV1Response, OpenAuction } from '@eatbid/contracts/api/v1/auctions';

import type { AuctionRead, OpenAuctionListRead } from '@/api/auctions/server';
import type { OpenAuctionListInput } from '@/api/auctions';

import { kstDate } from './_utils/kst-time';

/** 판 하나를 위한 조회의 실패는 그 판만 비운다. */
export async function settle<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

/** 열린 공고 줄은 마감 날 학교 이름으로 찾는다 — 이 공고의 참가제한지역과 같은 날 이 학교 공고가 거기서만 온다. */
export async function readOpenRows(
  auction: AuctionV1Response,
  readOpenAuctions: (input: OpenAuctionListInput) => Promise<OpenAuctionListRead>
): Promise<readonly OpenAuction[]> {
  const deadline = auction.schedule.deadlineAt;
  const organization = auction.organization;
  if (deadline === null || organization === null || organization.name === null) return [];
  const read = await settle(
    readOpenAuctions({
      q: organization.name.slice(0, 64),
      closesOn: kstDate(deadline)
    })
  );
  if (read?.kind !== 'page') return [];
  return read.response.auctions.filter(
    (row) => row.organization?.organizationId === organization.organizationId
  );
}

/**
 * 같은 날 공고마다 품목을 읽는다. 장부 줄에는 품목이 없다. 품목이 없으면 eaT 공고명을 대신 쓴다 — 공고명에 품목 낱말이 드는 일이 많아 사장님이
 * eaT에서 보던 이름으로 알아본다(#1136). 못 읽은 공고는 품목 모름으로 둔다 — 줄 하나 때문에 화면을 실패로 만들지 않는다.
 */
export async function readItems(
  ids: readonly string[],
  readAuction: (input: { readonly auctionId: string }) => Promise<AuctionRead>
): Promise<ReadonlyMap<string, string | null>> {
  const reads = await Promise.all(ids.map((auctionId) => settle(readAuction({ auctionId }))));
  return new Map(
    ids.map((auctionId, index) => {
      const read = reads[index];
      return [
        auctionId,
        read?.kind === 'auction'
          ? (read.response.classification?.itemLabel ?? read.response.identity.title ?? null)
          : null
      ];
    })
  );
}
