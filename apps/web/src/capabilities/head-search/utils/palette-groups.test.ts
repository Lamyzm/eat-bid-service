import { describe, expect, test } from 'bun:test';
import type { SearchDirectoryV1Response } from '@eatbid/contracts/api/v1/directory';

import { recentGroup, resultGroups } from './palette-groups';

const empty: SearchDirectoryV1Response = {
  query: { q: '김해', kind: null },
  asOf: '2026-12-11T03:00:00Z',
  organizations: { totalCount: 0, rows: [] },
  areas: {
    totalCount: 0,
    window: { fromMonth: '2025-12', throughMonth: '2026-11' },
    floorRate: { value: '90.000', unit: 'percentage-points' },
    roundSummaryBuildId: '4961',
    rows: []
  },
  auctions: null
};

const openAuction = (id: string, closesAt: string) => ({
  auctionAttemptId: id,
  title: `1월 축산물 ${id}`,
  displayBidNo: `E261204-70662${id}-0`,
  closesAt,
  floorRate: { value: '90.000', unit: 'percentage-points' as const }
});

describe('팔레트 묶음 만들기', () => {
  test('마감 전 공고는 첫 학교 아래에만 두 줄 달고 KST 날짜로 적는다', () => {
    const groups = resultGroups({
      ...empty,
      organizations: {
        totalCount: 24,
        rows: [
          {
            organizationId: '41',
            label: '김해초등학교',
            openAuctionCount: 3,
            // 2026-12-14T16:00Z는 KST로 12월 15일 (화) 01시다.
            openAuctions: [
              openAuction('1', '2026-12-14T16:00:00Z'),
              openAuction('2', '2026-12-16T01:00:00Z'),
              openAuction('3', '2026-12-17T01:00:00Z')
            ]
          },
          {
            organizationId: '42',
            label: '김해중학교',
            openAuctionCount: 1,
            openAuctions: [openAuction('4', '2026-12-16T01:00:00Z')]
          }
        ]
      }
    });
    expect(groups.map((group) => group.heading)).toEqual(['학교']);
    const items = groups[0]!.items;
    expect(items.map((item) => item.shape)).toEqual(['row', 'sub', 'sub', 'row', 'more']);
    expect(items[0]).toMatchObject({
      href: '/organizations/41',
      right: '마감 전 공고 3건',
      highlight: true
    });
    expect(items[1]).toMatchObject({
      href: '/auctions/1',
      meta: '12월 15일 (화) 마감',
      right: '하한율 90%',
      label: '김해초등학교, 1월 축산물 1, 12월 15일 (화) 마감, 하한율 90%, 공고'
    });
    expect(items[4]).toMatchObject({
      name: '학교 24곳 더 보기',
      href: '/search?q=%EA%B9%80%ED%95%B4',
      recent: null
    });
  });

  test('지역 줄은 참가제한지역 이름과 지난 12달 공고 수로 지역 분석에 간다', () => {
    const groups = resultGroups({
      ...empty,
      organizations: null,
      areas: {
        ...empty.areas!,
        totalCount: 1,
        rows: [
          {
            area: {
              codeValueId: '15653',
              code: '15653',
              scheme: 'eat:eligibility-area',
              label: '경남/김해시'
            },
            auctionCount: 1392
          }
        ]
      }
    });
    expect(groups[0]!.items).toEqual([
      expect.objectContaining({
        name: '참가제한지역 경남 김해시',
        right: '지난 12달 공고 1,392건',
        href: '/floor?area=15653',
        recent: { kind: 'area', id: '15653', label: '참가제한지역 경남 김해시' }
      })
    ]);
  });

  test('공고번호 줄은 번호를 곁에 두고 개찰 전이면 마감일을 적는다', () => {
    const groups = resultGroups({
      query: { q: 'E261204-706627', kind: null },
      asOf: '2026-12-11T03:00:00Z',
      organizations: null,
      areas: null,
      auctions: {
        totalCount: 1,
        rows: [
          {
            auctionAttemptId: '9',
            displayBidNo: 'E261204-706627-1',
            title: '1월 축산물 구매',
            organization: { organizationId: '41', label: '김해초등학교' },
            announcedAt: '2026-12-04T01:00:00Z',
            deadlineAt: '2026-12-15T01:00:00Z',
            openedAt: null
          }
        ]
      }
    });
    expect(groups[0]!.items[0]).toMatchObject({
      name: '김해초등학교 1월 축산물 구매',
      meta: 'E261204-706627-1',
      right: '12월 15일 (화) 마감',
      href: '/auctions/9'
    });
  });

  test('최근 본은 종류 칩을 달고 숫자 id로 다시 연다', () => {
    expect(recentGroup([])).toBeNull();
    expect(
      recentGroup([{ kind: 'area', id: '15653', label: '참가제한지역 경남 김해시' }])?.items[0]
    ).toMatchObject({
      kind: 'area',
      href: '/floor?area=15653',
      label: '참가제한지역 경남 김해시, 지역'
    });
  });
});
