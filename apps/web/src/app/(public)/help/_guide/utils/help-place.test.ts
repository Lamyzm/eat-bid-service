import { describe, expect, it } from 'bun:test';

import { helpPlaceOf } from './help-place';

const NAMES = { articles: ['extend'], groups: ['start'] };

describe('주소가 여는 도움말 화면', () => {
  it('글 이름이면 그 글, install이면 설치 안내를 연다', () => {
    expect(helpPlaceOf('extend', NAMES)).toEqual({ screen: 'extend', group: null });
    expect(helpPlaceOf('install', NAMES)).toEqual({ screen: 'install', group: null });
  });

  it('묶음 이름이면 첫 화면에서 그 묶음을 편다', () => {
    expect(helpPlaceOf('start', NAMES)).toEqual({ screen: 'help', group: 'start' });
  });

  it('이름이 없거나 모르는 이름이면 첫 화면이다', () => {
    for (const hash of ['', 'help', 'find', 'unknown'])
      expect(helpPlaceOf(hash, NAMES)).toEqual({ screen: 'help', group: null });
  });
});
