import { describe, expect, test } from 'bun:test';

import { AREAS, BASIS, summaryOf } from '../__fixtures__/notices';
import { scopeName } from './condition-words';

const { gimhae, changwon } = AREAS;

describe('지역과 품목을 한 이름으로 부르기(condition-words)', () => {
  test('지역과 품목이 하나씩이면 이름을 잇는다', () => {
    expect(scopeName(summaryOf({ area: [changwon.codeValueId], item: ['육류'] }))).toBe(
      '경남 창원시 육류'
    );
  });

  test('지역이 둘 이상이면 첫 이름과 수로, 품목은 셋부터 첫 이름과 수로 줄인다', () => {
    const area = [gimhae.codeValueId, changwon.codeValueId];
    expect(scopeName(summaryOf({ area, item: ['육류', '가금류'] }))).toBe(
      '경남 김해시 등 2곳의 육류, 가금류'
    );
    expect(scopeName(summaryOf({ area, item: ['육류', '가금류', '수산물'] }))).toBe(
      '경남 김해시 등 2곳의 육류 등 3개 품목'
    );
  });

  test('전국에서 품목만 걸었으면 품목만 부르고, 아무것도 걸지 않았으면 부를 것이 없다', () => {
    expect(scopeName(summaryOf({ area: [], item: ['육류'] }))).toBe('육류');
    expect(scopeName(summaryOf({ area: [] }))).toBeNull();
  });

  test('날이나 이름으로도 걸렀거나 이름을 모르는 지역이면 부르지 않는다', () => {
    expect(scopeName(summaryOf({ day: '2026-12-31' }))).toBeNull();
    expect(scopeName(summaryOf({ q: '가온' }))).toBeNull();
    expect(scopeName(summaryOf({ area: ['999'] }))).toBeNull();
    expect(
      scopeName(
        summaryOf(
          { area: ['999'] },
          {
            ...BASIS,
            nationwide: [
              { id: '999', code: '15660', sidoCode: '15', sido: '경남', sigungu: '의령군' }
            ]
          }
        )
      )
    ).toBe('경남 의령군');
  });
});
