import { describe, expect, test } from 'bun:test';
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';

import {
  EMPTY_HINT,
  FAILED_STATUS,
  noMatchStatus,
  ONE_CHAR_HINT,
  panelView,
  SEARCHING_STATUS
} from './panel-view';
import { highlightOf, type HeadSearchMenuGroup } from './search-options';

const menus: HeadSearchMenuGroup[] = [
  {
    label: '메뉴',
    items: [
      { title: '결과', url: '/results' },
      { title: '넣을 공고', url: '/work' },
      { title: '성적', url: '/review' },
      { title: '심화 분석', url: '/analysis' }
    ]
  },
  { label: '내 계정', items: [{ title: '사업장', url: '/setup' }] }
];

const response: HeadSearchV1Response = {
  areas: [
    { codeValueId: '7651', code: '15653', scheme: 'eat:eligibility-area', label: '경남/김해시' }
  ],
  organizations: [
    {
      organizationId: '41',
      name: '김해삼계초등학교',
      area: {
        codeValueId: '812',
        code: '48250',
        scheme: 'eat:auction-location-sigungu',
        label: '경남/김해시'
      }
    }
  ],
  auctions: [],
  meta: { asOf: '2026-12-16T09:00:00Z' }
};

describe('머리 찾기 판 꼴(#938, #997 안 2)', () => {
  test('빈 칸은 안내 한 줄과 메뉴 묶음 전부를 칸으로 나란히 둔다', () => {
    const view = panelView('', menus, { kind: 'short' });
    expect(view.hint).toBe(EMPTY_HINT);
    expect(view.layout).toBe('grid');
    expect(view.groups.map((group) => [group.value, group.items.length])).toEqual([
      ['메뉴', 4],
      ['내 계정', 1]
    ]);
  });

  test('한 글자는 맞는 메뉴 이름만 보이고 두 글자부터 찾는다고 말한다', () => {
    const view = panelView('공', menus, { kind: 'short' });
    expect(view.hint).toBe(ONE_CHAR_HINT);
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0]?.items.map((item) => item.label)).toEqual(['넣을 공고']);
  });

  test('두 글자 이상은 맞는 메뉴(위)와 지역·학교 결과(아래)를 잇고 줄마다 숫자 id 주소로 간다', () => {
    const view = panelView('김해', menus, { kind: 'found', response, stale: false });
    expect(view.groups.map((group) => group.value)).toEqual(['지역', '학교']);
    expect(view.groups[0]?.items[0]).toMatchObject({
      label: '경남 김해시',
      sub: '참가제한지역',
      href: '/analysis?r=7651'
    });
    expect(view.groups[1]?.items[0]).toMatchObject({
      label: '김해삼계초등학교',
      sub: '경남 김해시',
      href: '/organizations/41'
    });
    expect(view.status).toBeNull();
  });

  test('맞는 메뉴는 세 줄까지만 찾기 결과 위에 둔다', () => {
    const many: HeadSearchMenuGroup[] = [
      {
        label: '메뉴',
        items: ['공고 1', '공고 2', '공고 3', '공고 4'].map((title, index) => ({
          title,
          url:
            index === 0 ? '/work' : index === 1 ? '/results' : index === 2 ? '/review' : '/analysis'
        }))
      }
    ];
    const view = panelView('공고', many, {
      kind: 'found',
      response: { ...response, areas: [], organizations: [] },
      stale: false
    });
    expect(view.groups[0]?.items).toHaveLength(3);
  });

  test('묻는 중·실패·맞는 것 없음은 아래 상태 한 줄로 말하고 맞는 메뉴는 남긴다', () => {
    expect(panelView('성적', menus, { kind: 'searching' })).toMatchObject({
      status: SEARCHING_STATUS,
      groups: [{ value: '메뉴' }]
    });
    expect(panelView('김해', menus, { kind: 'failed' }).status).toBe(FAILED_STATUS);
    const none = panelView('없는곳', menus, {
      kind: 'found',
      response: { ...response, areas: [], organizations: [] },
      stale: false
    });
    expect(none.groups).toEqual([]);
    expect(none.status).toBe(noMatchStatus('없는곳'));
  });

  test('공고 줄은 번호와 학교 이름을 잇고 마감 시각을 오른쪽에 둔다', () => {
    const view = panelView('706941', menus, {
      kind: 'found',
      response: {
        ...response,
        areas: [],
        organizations: [],
        auctions: [
          {
            auctionId: '8101',
            displayBidNumber: 'E261215-706941-0',
            title: '농산물 구매',
            organizationName: '남산초',
            deadlineAt: '2026-12-18T01:00:00Z',
            openedAt: null
          }
        ]
      },
      stale: false
    });
    expect(view.groups[0]).toMatchObject({
      value: '공고번호',
      items: [{ label: 'E261215-706941-0 남산초', sub: '12-18 10:00 마감', href: '/auctions/8101' }]
    });
  });

  test('앞 검색어의 결과는 자리를 지키되 고를 수 없게 하고 찾는 중이라고 말한다', () => {
    const view = panelView('김해삼', menus, { kind: 'found', response, stale: true });
    expect(view.status).toBe(SEARCHING_STATUS);
    expect(
      view.groups.flatMap((group) => group.items).every((item) => item.disabled === true)
    ).toBe(true);
  });

  test('한 글자는 위 메뉴 이름과 그 화면 안 탭을 함께 내고 오른쪽에 어디 있는지 적는다(#1019)', () => {
    const groups = [
      {
        label: '결과',
        items: [
          { title: '내 공고', url: '/results' as const },
          { title: '내 지역 다른 공고', url: '/results/others' as const }
        ]
      },
      { label: '성적', items: [{ title: '사업장별 성적', url: '/review' as const }] },
      { label: '운영', note: '운영자만', items: [{ title: '할 일', url: '/admin' as const }] }
    ];
    const view = panelView('성', groups, { kind: 'short' });
    expect(view.groups[0]?.items.map((item) => [item.label, item.sub, item.href])).toEqual([
      ['성적', '메뉴', '/review'],
      ['사업장별 성적', '성적 > 사업장별 성적', '/review']
    ]);
    const empty = panelView('', groups, { kind: 'short' });
    expect(empty.groups.map((group) => [group.value, group.note ?? null])).toEqual([
      ['결과', null],
      ['성적', null],
      ['운영', '운영자만']
    ]);
  });

  test('사업장이 둘 이상이면 빈 칸 판 맨 아래에 사업장마다 그 결과로 가는 칩과 모두 보기를 둔다', () => {
    const two = [
      { businessId: '3', name: '한빛식품' },
      { businessId: '5', name: '대성축산' }
    ];
    const view = panelView('', menus, { kind: 'short' }, two);
    const row = view.groups.at(-1);
    expect(row).toMatchObject({ value: '내 사업장', note: '2곳', chips: true });
    expect(row?.items.map((item) => [item.label, item.href])).toEqual([
      ['한빛식품', '/results?biz=3'],
      ['대성축산', '/results?biz=5'],
      ['2곳 모두 보기', '/results']
    ]);
    expect(
      panelView('', menus, { kind: 'short' }, two.slice(0, 1)).groups.some(
        (group) => group.value === '내 사업장'
      )
    ).toBe(false);
  });

  test('빈 칸 판은 지금 화면의 탭 하나만 칠한다 — 아래 주소에서 위 탭까지 칠하지 않는다', () => {
    const groups = [
      {
        label: '결과',
        items: [
          { title: '내 공고', url: '/results' as const },
          { title: '내 지역 다른 공고', url: '/results/others' as const }
        ]
      }
    ];
    const current = (path: string) =>
      panelView('', groups, { kind: 'short' }, [], undefined, path)
        .groups[0]?.items.filter((item) => item.current)
        .map((item) => item.label);
    expect(current('/results/others')).toEqual(['내 지역 다른 공고']);
    expect(current('/results')).toEqual(['내 공고']);
    expect(current('/work')).toEqual([]);
  });

  test('강조는 친 글이 든 첫 조각이고 없으면 강조하지 않는다', () => {
    expect(highlightOf('김해삼계초등학교', '삼계')).toEqual({
      before: '김해',
      hit: '삼계',
      after: '초등학교'
    });
    expect(highlightOf('경남 김해시', '경남김해')).toBeNull();
  });
});
