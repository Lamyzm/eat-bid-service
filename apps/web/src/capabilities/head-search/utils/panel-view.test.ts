import { describe, expect, test } from 'bun:test';
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';

import {
  FAILED_STATUS,
  groupsOf,
  panelView,
  picksFirst,
  SEARCHING_STATUS,
  searchTerm,
  statusOf,
  type HeadSearchState,
  type PanelInput
} from './panel-view';
import type { RecentPlace } from './recent-place';
import { oneCharTip } from './search-kinds';
import { highlightOf, type HeadSearchMenuGroup } from './search-options';

const menus: HeadSearchMenuGroup[] = [
  {
    label: '결과',
    items: [
      { title: '내 공고', url: '/results' },
      { title: '내 지역 다른 공고', url: '/results/others' }
    ]
  },
  { label: '넣을 공고', items: [{ title: '넣을 공고', url: '/work' }] },
  { label: '성적', items: [{ title: '사업장별 성적', url: '/review' }] }
];

const empty: HeadSearchV1Response = {
  areas: [],
  organizations: [],
  auctions: [],
  meta: { asOf: '2026-12-16T09:00:00Z' }
};

const named: HeadSearchV1Response = {
  ...empty,
  areas: [
    { codeValueId: '7651', code: '15653', scheme: 'eat:eligibility-area', label: '경남/김해시' }
  ],
  organizations: [
    {
      organizationId: '41',
      name: '김해가온초등학교',
      area: {
        codeValueId: '812',
        code: '48250',
        scheme: 'eat:auction-location-sigungu',
        label: '경남/김해시'
      }
    }
  ]
};

const auction = (deadlineAt: string | null, organizationName: string | null = '가온중학교') => ({
  auctionId: '8101',
  displayBidNumber: 'E261215-123456-0',
  title: '농산물 구매',
  organizationName,
  deadlineAt,
  openedAt: null
});

const recent: RecentPlace[] = [
  { kind: 'school', id: '41', label: '가온중학교', detail: '경남 양산시' },
  { kind: 'firm', id: '7', label: '가나푸드', detail: null }
];

const found = (response: HeadSearchV1Response, stale = false): HeadSearchState => ({
  kind: 'found',
  response,
  stale
});
const view = (text: string, search: HeadSearchState, more: Partial<PanelInput> = {}) =>
  panelView({ text, search, menus, ...more });
const groupNames = (shown: ReturnType<typeof view>) => groupsOf(shown).map((group) => group.value);
const labels = (shown: ReturnType<typeof view>) =>
  groupsOf(shown).flatMap((group) => group.items.map((item) => item.label));

describe('빈 칸 판(#1326)', () => {
  test('최근 찾은 것, 화면 바로 가기, 내 사업장 차례로 서고 첫 줄을 미리 고르지 않는다', () => {
    const shown = view(
      '  ',
      { kind: 'short' },
      {
        recent,
        firms: true,
        businesses: ['해오름푸드', '들꽃축산', '맑은샘식품', '온누리미트'].map((name, index) => ({
          businessId: String(index + 1),
          name
        }))
      }
    );
    expect(groupNames(shown)).toEqual(['최근 찾은 것', '화면 바로 가기', '내 사업장 4곳']);
    expect(labels(shown).slice(-4)).toEqual([
      '해오름푸드',
      '들꽃축산',
      '맑은샘식품',
      '4곳 모두 보기'
    ]);
    expect(picksFirst(shown)).toBe(false);
  });

  test('찾은 적이 없고 사업장이 하나면 화면 바로 가기만 남는다', () => {
    const shown = view(
      '',
      { kind: 'short' },
      { businesses: [{ businessId: '1', name: '해오름푸드' }] }
    );
    expect(shown).toMatchObject({ kind: 'home', recent: null, businesses: null });
    expect(labels(shown)).toEqual(['내 공고', '내 지역 다른 공고', '넣을 공고', '사업장별 성적']);
  });

  test('지금 화면 하나만 칠한다 — 아래 주소에서 위 탭까지 칠하지 않는다', () => {
    const current = (pathname: string) =>
      groupsOf(view('', { kind: 'short' }, { pathname }))
        .flatMap((group) => group.items)
        .filter((item) => item.current)
        .map((item) => item.label);
    expect(current('/results/others')).toEqual(['내 지역 다른 공고']);
    expect(current('/results')).toEqual(['내 공고']);
    expect(current('/organizations/41')).toEqual([]);
  });

  test('업체 화면이 닫힌 배포에서는 최근 찾은 업체를 빼고 나머지는 숫자 id 주소로 간다', () => {
    const shown = view('', { kind: 'short' }, { recent });
    expect(groupsOf(shown)[0]?.items.map((item) => [item.label, item.sub, item.href])).toEqual([
      ['가온중학교', '학교 · 경남 양산시', '/organizations/41']
    ]);
  });
});

describe('친 글로 찾은 판(#1326)', () => {
  test('한 글자는 맞는 화면과 두 글자부터 찾는다는 안내를 둔다', () => {
    const shown = view('성', { kind: 'short' }, { firms: true });
    expect(shown).toMatchObject({ kind: 'results', tip: oneCharTip(true) });
    expect(statusOf(shown)).toEndWith(oneCharTip(true));
    expect(groupsOf(shown)[0]?.items.map((item) => [item.label, item.sub, item.href])).toEqual([
      ['성적', '메뉴', '/review'],
      ['사업장별 성적', '성적 화면', '/review']
    ]);
  });

  test('지역 다음에 학교가 서고 줄마다 숫자 id 주소로 가며 최근에 남길 곳을 안다', () => {
    const shown = view('김해', found(named));
    expect(groupNames(shown)).toEqual(['지역', '학교']);
    expect(groupsOf(shown)[0]?.items[0]).toMatchObject({
      label: '경남 김해시',
      sub: '참가제한지역',
      href: '/analysis?r=7651'
    });
    expect(groupsOf(shown)[1]?.items[0]).toMatchObject({
      label: '김해가온초등학교',
      sub: '경남 김해시',
      href: '/organizations/41',
      place: { kind: 'school', id: '41', detail: '경남 김해시' }
    });
    expect(picksFirst(shown)).toBe(true);
  });

  test('묶음이 다섯 줄까지 찼을 때만 다섯 곳까지라고 적는다', () => {
    const organizations = Array.from({ length: 5 }, (_, index) => ({
      organizationId: String(index + 1),
      name: `가온${index}초등학교`,
      area: null
    }));
    const note = (count: number) =>
      groupsOf(view('가온', found({ ...empty, organizations: organizations.slice(0, count) })))[0]
        ?.note;
    expect(note(5)).toBe('5곳까지');
    expect(note(4)).toBeUndefined();
  });

  test('공고는 학교 이름 아래에 번호와 공고 이름을 두고 오늘 마감을 가린다', () => {
    const row = (deadlineAt: string | null, organization?: string | null) =>
      groupsOf(
        view('123456', found({ ...empty, auctions: [auction(deadlineAt, organization)] }))
      )[0];
    expect(row('2026-12-18T01:00:00Z')).toMatchObject({
      value: '지금 넣을 수 있는 공고',
      items: [
        {
          label: '가온중학교',
          sub: 'E261215-123456-0 · 농산물 구매',
          href: '/auctions/8101',
          deadline: { text: '12-18 10:00 마감', today: false }
        }
      ]
    });
    expect(row('2026-12-16T12:00:00Z')?.items[0]?.deadline).toEqual({
      text: '오늘 21:00 마감',
      today: true
    });
    expect(row(null, null)?.items[0]).toMatchObject({
      label: '농산물 구매',
      sub: 'E261215-123456-0'
    });
    expect(row(null)?.items[0]?.deadline).toBeUndefined();
  });

  test('답을 기다리는 동안 고를 수 없는 한 줄이 첫 결과의 자리를 지킨다', () => {
    const shown = view('김해', { kind: 'searching' });
    expect(groupsOf(shown).flatMap((group) => group.items)).toMatchObject([
      { kind: 'waiting', disabled: true, href: null }
    ]);
    expect(statusOf(shown)).toBe(SEARCHING_STATUS);
  });

  test('앞 검색어의 결과는 자리를 지키되 고를 수 없게 한다', () => {
    const shown = view('김해가', found(named, true));
    expect(statusOf(shown)).toBe(SEARCHING_STATUS);
    expect(
      groupsOf(shown)
        .flatMap((group) => group.items)
        .every((item) => item.disabled)
    ).toBe(true);
    expect(statusOf(view('김해가', found(empty, true)))).toBe(SEARCHING_STATUS);
  });

  test('결과가 나오면 보이는 결과의 수를 읽어 준다', () => {
    const shown = view('김해', found(named));
    const rows = groupsOf(shown)
      .flatMap((group) => group.items)
      .filter((item) => item.kind !== 'more');
    expect(rows.length).toBeGreaterThan(0);
    expect(statusOf(shown)).toBe(`검색 결과 ${rows.length}개가 보여요.`);
  });

  test('못 읽었으면 까닭을 보이고 맞는 화면은 남긴다', () => {
    const shown = view('성적', { kind: 'failed' });
    expect(shown).toMatchObject({ kind: 'results', tip: FAILED_STATUS, status: FAILED_STATUS });
    expect(groupNames(shown)).toEqual(['화면']);
  });
});

describe('결과가 없는 판(#1326)', () => {
  test('이름이 없으면 앞 두 글자로 다시 찾기와 넣을 공고 보기를 준다', () => {
    const shown = view('가온해들초', found(empty), { recent, firms: true });
    expect(shown).toMatchObject({ kind: 'none', title: '‘가온해들초’ 검색 결과가 없어요' });
    expect(groupsOf(shown)[0]?.items).toMatchObject([
      { label: '‘가온’으로 다시 찾기', refine: '가온', href: null },
      { label: '넣을 공고 보기', href: '/work' }
    ]);
    expect(groupNames(shown)[1]).toBe('최근 찾은 것');
    expect(picksFirst(shown)).toBe(true);
  });

  test('두 글자로 못 찾으면 더 줄이라고 하지 않는다', () => {
    const shown = view('가온', found(empty));
    expect(labels(shown)).toEqual(['넣을 공고 보기']);
    expect(shown).toMatchObject({ detail: '이름이 맞는지 확인해 주세요.' });
    expect(picksFirst(shown)).toBe(false);
  });

  test('여섯 자리가 안 되는 번호는 어떻게 넣는지 말하고 아무 줄도 미리 고르지 않는다', () => {
    for (const shown of [
      view('1234', found(empty), { recent }),
      view('7', { kind: 'short' }, { recent })
    ]) {
      expect(shown).toMatchObject({
        kind: 'none',
        title: '공고번호는 여섯 자리부터 찾아요',
        actions: null
      });
      expect(picksFirst(shown)).toBe(false);
    }
  });

  test('여섯 자리 번호가 없으면 지금 넣을 수 있는 공고만 나온다고 말한다', () => {
    const shown = view('E261215-999999-0', found(empty));
    expect(shown).toMatchObject({
      kind: 'none',
      title: '‘E261215-999999-0’ 공고가 없어요',
      tabs: []
    });
    expect(labels(shown)).toEqual(['넣을 공고 보기']);
    // 미리 고르면 없는 번호에서 누른 Enter가 다른 화면을 연다.
    expect(picksFirst(shown)).toBe(false);
  });

  test('이름에 숫자가 든 곳을 찾으면 번호 안내 대신 결과를 보인다', () => {
    const shown = view(
      '365',
      found({ ...empty, organizations: [{ organizationId: '9', name: '365유치원', area: null }] })
    );
    expect(labels(shown)).toEqual(['365유치원']);
  });
});

describe('친 글 강조', () => {
  test('친 글이 든 첫 조각이고 없으면 강조하지 않는다', () => {
    expect(highlightOf('김해가온초등학교', '가온')).toEqual({
      before: '김해',
      hit: '가온',
      after: '초등학교'
    });
    expect(highlightOf('경남 김해시', '경남김해')).toBeNull();
  });
});

describe('찾을 글', () => {
  test('치는 도중의 끝 낱자는 빼고 찾는다', () => {
    expect(searchTerm('김ㅎ')).toBe('김');
    expect(searchTerm('김해')).toBe('김해');
    expect(searchTerm('ㄱ')).toBe('');
    expect(searchTerm('123456')).toBe('123456');
  });
});
