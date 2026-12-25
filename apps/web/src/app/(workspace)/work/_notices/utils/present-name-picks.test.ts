import { describe, expect, test } from 'bun:test';

import { BASIS } from '@/app/(workspace)/work/__fixtures__/notices';
import { areaOf } from '@/app/(workspace)/work/_utils/areas';
import { enterPick, namePicks } from './present-name-picks';

const names = (text: string) =>
  namePicks(text, BASIS.catalog, ['육류', '가금류']).map(({ name }) => name);

const area = (id: string, code: string, label: string) =>
  areaOf({ codeValueId: id, code, scheme: 'eat:eligibility-area', label });

describe('찾은 글을 거름으로 바꾸기(present-name-picks)', () => {
  test('시도를 적으면 시도 전체가 먼저이고 시군구가 뒤따른다', () => {
    expect(names('경남')).toEqual(['경남 전체', '경남 김해시', '경남 창원시']);
  });

  test('시군구 이름과 띄어 쓴 온 이름의 앞머리로 찾는다', () => {
    expect(names('김해')).toEqual(['경남 김해시']);
    expect(names('경남 창')).toEqual(['경남 창원시']);
  });

  test('품목 이름도 찾고, 가운데 글자만 맞는 것과 빈 글은 찾지 않는다', () => {
    expect(names('육')).toEqual(['육류']);
    expect(names('해시')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });

  test('Enter는 하나로 정해질 때만 거름을 건다', () => {
    const areas = [
      area('1', '03001', '대구/동구'),
      area('2', '02001', '부산/동구'),
      area('3', '02000', '부산/전체'),
      area('4', '02002', '부산/동래구')
    ];
    const entered = (text: string) => enterPick(namePicks(text, areas, []))?.name ?? null;
    expect(entered('동구')).toBeNull();
    expect(entered('동')).toBeNull();
    expect(entered('부산 동구')).toBe('부산 동구');
    expect(entered('부산')).toBe('부산 전체');
    expect(entered('동래')).toBe('부산 동래구');
    expect(entered('없는 이름')).toBeNull();
  });

  test('고르면 그 지역만 남기고 적은 글을 지운다', () => {
    expect(namePicks('강서', BASIS.catalog, [])[0]?.patch).toEqual({
      area: ['201'],
      without: [],
      q: ''
    });
  });
});
