import { describe, expect, test } from 'bun:test';

import { extensionView } from './present-extension';

const business = (businessId: string, firstEatObservedAt: string | null) => ({
  businessId,
  firstEatObservedAt
});
const OBSERVED = '2026-12-15T01:00:00Z';

describe('크롬 확장 칸의 상태', () => {
  test('연결된 사업장이 없으면 연결 전이고, 추가하면 무엇이 나오는지 말한다', () => {
    expect(extensionView([])).toMatchObject({ isConnected: false, name: '연결 전' });
    expect(extensionView([business('1', null)]).caption).toBe(
      '추가하면 eaT 공고 옆에 eatbid 값이 나와요'
    );
  });

  test('일부만 연결되면 몇 곳 중 몇 곳인지, 모두 연결되면 모두라고 말한다', () => {
    expect(extensionView([business('1', OBSERVED), business('2', null)])).toMatchObject({
      name: '일부 연결',
      caption: '사업장 2곳 중 1곳 연결',
      guide: expect.stringContaining('eatbid 패널을 열면 연결돼요')
    });
    expect(extensionView([business('1', OBSERVED), business('2', OBSERVED)]).caption).toBe(
      '사업장 2곳 모두 연결됐어요'
    );
    expect(extensionView([business('1', OBSERVED)]).caption).toBe('사업장 1곳이 연결됐어요');
  });
});
