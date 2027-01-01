import { describe, expect, test } from 'bun:test';

import { AREAS, BASIS, CATALOG } from '@/app/(workspace)/work/__fixtures__/notices';
import {
  areaFullName,
  areaOf,
  areaShortName,
  hasUnnamed,
  presentBasis,
  resolveAreas,
  toggleArea
} from './areas';

const untouched = { chosen: null, without: [] };

describe('참가제한지역 읽기(areas)', () => {
  test('코드 끝 세 자리가 000이면 시도 전체이고 이름은 라벨에서 읽는다', () => {
    expect(areaOf(AREAS.gyeongnam)).toMatchObject({ sidoCode: '15', sigungu: null });
    expect(areaFullName(areaOf(AREAS.gyeongnam))).toBe('경남 전체');
    expect(areaFullName(areaOf(AREAS.gimhae))).toBe('경남 김해시');
    expect(areaShortName(areaOf(AREAS.gimhae))).toBe('김해시');
  });

  test('이름을 관측하지 못한 코드는 코드 글로 부른다', () => {
    expect(areaFullName(areaOf(AREAS.unnamed))).toBe('코드 09001');
  });
});

test('전국 지역은 시도 전체, 시군구, 묶이지 않은 지역을 모두 이름의 원천으로 삼는다', () => {
  const row = (area: object) => ({ area });
  const national = {
    sidos: [
      { whole: row(AREAS.gyeongnam), areas: [row(AREAS.gimhae), row(AREAS.changwon)] },
      { whole: null, areas: [row(AREAS.gangseo)] }
    ],
    ungrouped: [row(AREAS.unnamed)]
  };
  const { nationwide } = presentBasis(
    CATALOG,
    { total: { areas: [] } } as never,
    national as never
  );
  expect(nationwide.map(areaFullName)).toEqual([
    '경남 전체',
    '경남 김해시',
    '경남 창원시',
    '부산 강서구',
    '코드 09001'
  ]);
});

describe('고른 지역 정하기(resolveAreas)', () => {
  test('고른 적이 없으면 최근 넣은 지역에 그 시도 전체를 함께 켠다', () => {
    const scope = resolveAreas(untouched, BASIS);
    expect(scope.kind).toBe('recent');
    expect(scope.added.map(areaFullName)).toEqual(['경남 전체']);
    expect(scope.ids).toEqual(['100', '101']);
  });

  test('넣은 기록이 없거나 전국을 골랐으면 지역을 거르지 않는다', () => {
    expect(resolveAreas(untouched, { ...BASIS, recent: [] })).toMatchObject({
      kind: 'nationwide',
      ids: []
    });
    expect(resolveAreas({ chosen: [], without: [] }, BASIS).kind).toBe('nationwide');
  });

  test('함께 켜진 시도 전체를 빼면 다시 켜지 않는다', () => {
    expect(resolveAreas({ chosen: null, without: ['100'] }, BASIS).ids).toEqual(['101']);
  });

  test('이름을 모르는 번호는 조건에서 지우지 않고, 다른 시도를 함께 켜지도 않는다', () => {
    const scope = resolveAreas({ chosen: ['999', '998'], without: [] }, BASIS);
    expect(scope.ids).toEqual(['998', '999']);
    expect(scope.added).toEqual([]);
    expect(scope.picked.map((area) => areaFullName(area))).toEqual(['고른 지역', '고른 지역']);
    expect(hasUnnamed(scope)).toBe(true);
  });

  test('마감 전 공고가 모두 빠진 지역은 전국 지역에서 이름을 찾고 그 시도 전체도 함께 켠다', () => {
    const uiryeong = { ...AREAS.gimhae, codeValueId: '999', code: '15720', label: '경남/의령군' };
    const scope = resolveAreas(
      { chosen: ['999'], without: [] },
      { ...BASIS, nationwide: [areaOf(uiryeong)] }
    );
    expect(scope.picked.map(areaFullName)).toEqual(['경남 의령군']);
    expect(scope.ids).toEqual(['100', '999']);
    expect(hasUnnamed(scope)).toBe(false);
  });
});

const press = (choice: Parameters<typeof toggleArea>[0], area: keyof typeof AREAS) =>
  toggleArea(choice, resolveAreas(choice, BASIS), areaOf(AREAS[area]), BASIS);

describe('지역 켜고 끄기(toggleArea)', () => {
  test('처음 고를 때는 최근 넣은 지역에 더한다', () => {
    expect(press(untouched, 'changwon').chosen).toEqual(['101', '102']);
  });

  test('함께 켜진 시도 전체를 누르면 꺼지고, 다시 누르면 켜진다', () => {
    const off = press(untouched, 'gyeongnam');
    expect(resolveAreas(off, BASIS).ids).toEqual(['101']);
    expect(resolveAreas(press(off, 'gyeongnam'), BASIS).ids).toEqual(['100', '101']);
  });

  test('직접 고른 시도 전체를 꺼도 시군구 때문에 되살아나지 않는다', () => {
    const picked = { chosen: ['100', '101'], without: [] };
    expect(resolveAreas(press(picked, 'gyeongnam'), BASIS).ids).toEqual(['101']);
  });

  test('고른 지역을 모두 끄면 최근 넣은 지역으로 돌아간다', () => {
    const off = press({ chosen: ['200'], without: [] }, 'busan');
    expect(resolveAreas(off, BASIS).kind).toBe('recent');
  });

  test('처음 거름으로 돌아가면 그동안 뺀 시도 전체도 잊는다', () => {
    const off = press({ chosen: ['102'], without: ['100'] }, 'changwon');
    expect(off).toEqual({ chosen: null, without: [] });
    expect(resolveAreas(off, BASIS).ids).toEqual(['100', '101']);
  });

  test('최근 넣은 지역까지 끄면 전국이다', () => {
    const off = press({ chosen: ['101'], without: [] }, 'gimhae');
    expect(resolveAreas(off, BASIS).kind).toBe('nationwide');
  });

  test('최근 넣은 지역과 함께 켜지는 시도 전체를 마지막으로 끄면 되살아나지 않고 전국이다', () => {
    const off = press({ chosen: ['100'], without: [] }, 'gyeongnam');
    expect(resolveAreas(off, BASIS)).toMatchObject({ kind: 'nationwide', ids: [] });
  });

  test('그 시도의 지역을 모두 끄면 뺐던 시도 전체도 잊는다', () => {
    const choice = { chosen: ['101', '201'], without: ['200'] };
    expect(press(choice, 'gangseo')).toEqual({ chosen: ['101'], without: [] });
  });
});
