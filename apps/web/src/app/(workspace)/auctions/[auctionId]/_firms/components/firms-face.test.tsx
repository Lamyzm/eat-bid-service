import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';

import { firmsTitleOf } from '../utils/tile';
import { FirmsFace } from './firms-face';

const firm = (party: string, name: string, wins: number) =>
  ({ party, name, wins, bids: 5, above: null }) satisfies SchoolBidder;
const ONCE = [firm('1', '예시푸드', 1), firm('2', '예시유통', 1), firm('3', '예시상회', 0)];
const TWICE = [firm('1', '예시푸드', 2), firm('2', '예시유통', 1)];
const faceOf = (firms: readonly SchoolBidder[], businesses: readonly OwnBusiness[] = []) =>
  renderToStaticMarkup(
    <FirmsFace item='육류' bidders={{ notices: 9, firms }} businesses={businesses} />
  );
const textOf = (markup: string) => markup.replaceAll(/<!--.*?-->/g, '').replaceAll(/<[^>]+>/g, ' ');

describe('가장 많이 낙찰받은 횟수가 한 번인 학교', () => {
  test('한 업체를 최다 낙찰로 세우지 않고 업체 수를 크게, 낙찰한 업체를 모두 목록으로 보인다', () => {
    const markup = faceOf(ONCE);
    const text = textOf(markup);

    expect(firmsTitleOf(ONCE)).toBe('이 학교 낙찰 업체');
    expect(text).toContain('2곳');
    expect(text).toMatch(/육류\s+9\s*건에서\s+한 번씩/);
    expect(markup.match(/<li/g)).toHaveLength(2);
    expect(text).not.toContain('1번');
    expect(text).not.toContain('예시상회');
  });

  test('내 사업장은 목록에서 내 것으로 표시한다', () => {
    expect(textOf(faceOf(ONCE, [{ supplierPartyId: '2' } as OwnBusiness]))).toContain('내 사업장');
  });

  test('두 번 이상 낙찰한 업체가 있으면 지금처럼 최다 낙찰로 세운다', () => {
    expect(firmsTitleOf(TWICE)).toBe('이 학교 최다 낙찰');
    expect(textOf(faceOf(TWICE))).toContain('2번');
    expect(faceOf(TWICE).match(/<li/g)).toHaveLength(1);
  });
});
