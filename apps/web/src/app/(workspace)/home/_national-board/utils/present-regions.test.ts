import { describe, expect, test } from 'bun:test';

import { countsOf, regionsResponse, sidoWire } from '@/app/(workspace)/home/__fixtures__/national';
import { sidoId, sigunguId } from '@/app/(workspace)/home/__fixtures__/national-regions';

import { NEWS_KINDS, newsCount } from './news';
import {
  dayPictureOf,
  openingLook,
  openingProgress,
  pickedName,
  placeName,
  sidoViews,
  sigunguBoard
} from './present-regions';
import { openingPick, pickSido, pickSigungus } from './region-pick';

const GYEONGNAM = sidoId('15');
const GIMHAE = sigunguId('653');
const CHANGWON = sigunguId('714');
const YANGSAN = sigunguId('659');

const board = regionsResponse(
  [
    sidoWire('부산', { 해운대구: { notices: 40, results: 20, openings: 80, opened: 18 } }),
    sidoWire(
      '경남',
      {
        김해시: { notices: 9, results: 4, openings: 12, opened: 4 },
        창원시: { notices: 16, results: 0, openings: 20, opened: 0 },
        양산시: { notices: 1, results: 1, openings: 3, opened: 1 }
      },
      { notices: 2, results: 1, openings: 1, opened: 0 }
    ),
    sidoWire('세종')
  ],
  { unknown: { notices: 3, results: 2, openings: 4, opened: 1 } }
);

describe('지도와 타일의 건수', () => {
  test('볼 소식 단추의 수는 시도의 합에 지역 미표시를 더한 수다', () => {
    for (const kind of NEWS_KINDS) {
      const sidos = sidoViews(board, { kind, unreadLanes: [] }).reduce(
        (sum, { count }) => sum + count,
        0
      );
      expect(newsCount(board.totals, kind)).toBe(sidos + newsCount(board.unknownRegion, kind));
    }
  });

  test('시도의 수는 시군구 타일의 합에 시군구 미표시를 더한 수다', () => {
    for (const kind of NEWS_KINDS) {
      const { tiles, unknown } = sigunguBoard(board, GYEONGNAM, { kind, unreadLanes: [] });
      const sido = sidoViews(board, { kind, unreadLanes: [] }).find(({ id }) => id === GYEONGNAM);
      expect(sido?.count).toBe(tiles.reduce((sum, { count }) => sum + count, 0) + unknown);
    }
  });

  test('0건인 지역에는 0을 쓰고, 읽지 못한 갈래의 0건에만 –를 쓴다', () => {
    const digits = (unreadLanes: readonly ('notices' | 'results')[]) => {
      const news = { kind: 'results', unreadLanes } as const;
      return [
        ...sidoViews(board, news).map(({ digits }) => digits),
        sigunguBoard(board, GYEONGNAM, news).tiles.find(({ name }) => name === '창원시')?.digits
      ];
    };
    expect(digits([])).toEqual(['20', '6', '0', '0']);
    expect(digits(['results'])).toEqual(['20', '6', '–', '–']);
  });

  test('읽지 못한 갈래의 0건은 읽어 줄 때도 0건이라고 하지 않는다', () => {
    const texts = (unreadLanes: readonly ('notices' | 'results')[]) => {
      const news = { kind: 'results', unreadLanes } as const;
      return [
        sidoViews(board, news).map(({ name, countText }) => `${name} ${countText}`),
        sigunguBoard(board, GYEONGNAM, news).tiles.find(({ name }) => name === '창원시')?.countText
      ];
    };
    expect(texts([])).toEqual([['부산 20건', '경남 6건', '세종 0건'], '0건']);
    expect(texts(['results'])).toEqual([['부산 20건', '경남 6건', '세종 건수 모름'], '건수 모름']);
  });

  test('소식이 없는 시군구도 타일에 0건으로 서고, 이름은 짧게 부른다', () => {
    const { tiles, sidoName } = sigunguBoard(board, GYEONGNAM, {
      kind: 'results',
      unreadLanes: []
    });
    expect(sidoName).toBe('경남');
    expect(tiles).toHaveLength(18);
    const seats = tiles.map(({ seat: { row, column } }) => row * 10 + column);
    expect(seats).toEqual(seats.toSorted((left, right) => left - right));
    expect(tiles.find(({ name }) => name === '창원시')).toMatchObject({
      shortName: '창원',
      count: 0,
      heat: { full: false, strength: 0 }
    });
  });

  test('두 글자 이름은 끝 글자를 떼지 않는다', () => {
    const busan = regionsResponse([sidoWire('부산')]);
    const names = sigunguBoard(busan, sidoId('2'), { kind: 'all', unreadLanes: [] }).tiles.map(
      ({ shortName }) => shortName
    );
    expect(names).toContain('중구');
    expect(names).toContain('부산진');
  });

  test('응답에 없는 시도를 보고 있으면 타일은 빈 채로 선다', () => {
    expect(sigunguBoard(board, '', { kind: 'all', unreadLanes: [] })).toMatchObject({
      tiles: [],
      unknown: 0
    });
  });
});

describe('처음 타일에 보일 시도', () => {
  test('내가 가장 많이 넣은 시도이고, 모르면 오늘 소식이 가장 많은 시도다', () => {
    expect(openingLook(board, GYEONGNAM)).toBe(GYEONGNAM);
    expect(openingLook(board, null)).toBe(sidoId('2'));
    expect(openingLook(board, '1')).toBe(sidoId('2'));
    expect(openingLook(regionsResponse(), GYEONGNAM)).toBe('');
  });
});

describe('고른 지역의 이름', () => {
  test('전국, 시도 전체, 시군구 둘까지, 그 뒤는 몇 곳인지로 부른다', () => {
    const pick = pickSido(GYEONGNAM);
    const named = (sigungus: readonly string[]) => pickedName(board, pickSigungus(pick, sigungus));
    expect(pickedName(board, openingPick(GYEONGNAM))).toBe('전국');
    expect(pickedName(board, pick)).toBe('경남 전체');
    expect(named([GIMHAE])).toBe('경남 김해시');
    expect(named([GIMHAE, CHANGWON])).toBe('경남 김해시, 창원시');
    expect(named([GIMHAE, CHANGWON, YANGSAN])).toBe('경남 김해시, 창원시 외 1곳');
  });

  test('시도 이름이 시군구에 이미 들어 있으면 한 번만 부른다', () => {
    expect(placeName('세종', '세종시')).toBe('세종시');
    expect(placeName('제주', '제주시')).toBe('제주시');
    expect(placeName('제주', '서귀포시')).toBe('제주 서귀포시');
    expect(placeName('부산', '부산진구')).toBe('부산 부산진구');
  });
});

describe('오늘 개찰 진행', () => {
  test('전국은 지역 미표시까지, 시도는 시군구 미표시까지 센다', () => {
    expect(openingProgress(board, openingPick(GYEONGNAM), [])).toEqual({
      kind: 'left',
      openings: 120,
      left: 96
    });
    expect(openingProgress(board, pickSido(GYEONGNAM), [])).toEqual({
      kind: 'left',
      openings: 36,
      left: 31
    });
  });

  test('고른 시군구가 여럿이면 더한다', () => {
    const pick = pickSigungus(pickSido(GYEONGNAM), [GIMHAE, YANGSAN]);
    expect(openingProgress(board, pick, [])).toEqual({ kind: 'left', openings: 15, left: 10 });
  });

  test('결과가 모두 나왔으면 남은 건수 없이 다 나왔다고 한다', () => {
    const ended = regionsResponse([sidoWire('경남', {}, { openings: 9, opened: 9 })]);
    expect(openingProgress(ended, pickSido(GYEONGNAM), [])).toEqual({ kind: 'done', openings: 9 });
  });

  test('결과 수집이 늦어 하나도 읽지 못했으면 결과를 0건으로 세지 않는다', () => {
    const changwon = pickSigungus(pickSido(GYEONGNAM), [CHANGWON]);
    expect(openingProgress(board, changwon, ['results'])).toMatchObject({ kind: 'unread' });
    expect(openingProgress(board, changwon, ['notices'])).toMatchObject({ kind: 'left', left: 20 });
    expect(openingProgress(board, pickSido(GYEONGNAM), ['results'])).toMatchObject({
      kind: 'left',
      left: 31
    });
  });

  test('오늘 개찰이 없으면 전국에서만 다음 개찰일을 말한다', () => {
    const resting = regionsResponse([sidoWire('경남')], {
      nextOpening: { day: '2026-11-24', openings: 1_204 }
    });
    expect(openingProgress(resting, openingPick(GYEONGNAM), [])).toEqual({
      kind: 'none',
      next: '다음 개찰은 내일이고 1,204건이에요'
    });
    expect(openingProgress(resting, pickSido(GYEONGNAM), [])).toEqual({ kind: 'none', next: null });
    expect(openingProgress(regionsResponse(), openingPick(''), [])).toEqual({
      kind: 'none',
      next: null
    });
  });
});

describe('갈래의 건수', () => {
  test('개찰 수는 어느 갈래에도 세지 않는다', () => {
    const counts = countsOf({ notices: 3, results: 4, openings: 50, opened: 9 });
    expect(NEWS_KINDS.map((kind) => newsCount(counts, kind))).toEqual([7, 3, 4]);
  });
});

describe('하루 그림으로 가는 링크', () => {
  const { day } = board.meta;

  test('전국은 오늘만 싣고, 시도를 고르면 그 시도를 함께 싣는다', () => {
    expect(dayPictureOf(board, openingPick(GYEONGNAM))).toEqual({ day, area: null });
    expect(dayPictureOf(board, pickSido(GYEONGNAM))).toEqual({ day, area: GYEONGNAM });
  });

  test('시군구를 골라도 시도까지만 싣는다', () => {
    const picked = pickSigungus(pickSido(GYEONGNAM), [GIMHAE, CHANGWON]);
    expect(dayPictureOf(board, picked)).toEqual({ day, area: GYEONGNAM });
  });

  test('고른 시도에 오늘 개찰이 없으면 날을 비운다', () => {
    const sejong = board.sidos.find(({ sido }) => sido.label === '세종')!.sido.codeValueId;
    expect(dayPictureOf(board, pickSido(sejong))).toEqual({ day: null, area: sejong });
  });
});

describe('통합 전 코드를 합친 지역', () => {
  const HOST = sidoId('15');
  const withFolded = (openings: number) => ({
    ...board,
    sidos: board.sidos.map((entry) =>
      entry.sido.codeValueId === HOST
        ? { ...entry, foldedSidos: [{ sido: { ...entry.sido, codeValueId: '901' }, openings }] }
        : entry
    )
  });

  test('사업장 지역이 통합 전 코드면 그 건수를 받은 통합 코드를 먼저 보인다', () => {
    expect(openingLook(withFolded(0), '901')).toBe(HOST);
  });

  test('통합 전 코드에 오늘 개찰이 있으면 하루 그림을 전국으로 열어 그 공고를 빠뜨리지 않는다', () => {
    const { day } = board.meta;
    expect(dayPictureOf(withFolded(1), pickSido(HOST))).toEqual({ day, area: 'all' });
    expect(dayPictureOf(withFolded(0), pickSido(HOST))).toEqual({ day, area: HOST });
  });
});
