import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmPlace } from './firm-rows';

describe('업체의 등수', () => {
  test('명단을 읽지 못한 공고는 안 넣었다고 하지 않고 모른다고 한다', () => {
    expect(firmPlace({ points: null } as unknown as Round, '91')).toEqual({ kind: 'unknown' });
  });

  test('명단에 없는 업체는 넣지 않은 것이다', () => {
    expect(firmPlace({ points: [] } as unknown as Round, '91')).toEqual({ kind: 'absent' });
  });
});
