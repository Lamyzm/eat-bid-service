import { describe, expect, test } from 'bun:test';

import { AREAS, notice } from '../__fixtures__/notices';
import { presentNotice } from './present-notices';

describe('목록 줄(present-notices)', () => {
  test('원천 글을 고쳐 한 줄로 옮긴다', () => {
    expect(presentNotice(notice('1'))).toEqual({
      id: '1',
      day: '2026-12-24',
      time: '10:00',
      school: '가온중학교',
      subject: '육류, 가금류',
      brief: '육류, 가금류',
      areas: '경남 김해시',
      change: null,
      floorRate: '90%',
      baseAmount: '14,381,340'
    });
  });

  test('품목이 적히지 않은 공고는 숨기지 않고 공고 제목을 보이며, 좁은 줄에는 품목 미표시라고 적는다', () => {
    const line = presentNotice(notice('1', { itemLabel: null }));
    expect([line.subject, line.brief]).toEqual(['1월 급식 식재료 구매', '품목 미표시']);
  });

  test('품목이 셋 넘으면 좁은 줄에는 첫 품목과 나머지 수를 적는다', () => {
    const line = presentNotice(notice('1', { itemLabel: '농산물, 수산물 ,육류' }));
    expect([line.subject, line.brief]).toEqual(['농산물, 수산물, 육류', '농산물 외 2개']);
  });

  test('모르는 칸은 모름이다', () => {
    const line = presentNotice(
      notice('1', {
        organization: null,
        closesAt: null,
        baseAmount: null,
        floorRate: null,
        eligibilityAreas: null
      } as never)
    );
    expect(line).toMatchObject({
      school: '기관 모름',
      time: '모름',
      floorRate: '모름',
      baseAmount: '모름',
      areas: '모름'
    });
  });

  test('참가 제한이 여럿이면 첫 지역과 나머지 수를 적는다', () => {
    const areas = [AREAS.gimhae, AREAS.changwon, AREAS.busan];
    expect(presentNotice(notice('1', { eligibilityAreas: areas } as never)).areas).toBe(
      '경남 김해시 외 2곳'
    );
  });
});
