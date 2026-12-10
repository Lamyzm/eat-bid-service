import { describe, expect, test } from 'bun:test';

import type { MyBidBoardV1Response, MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { board } from '@/app/(workspace)/work/__fixtures__/bid-board';
import { loadWorkPage } from './load-work-page';

const listed = (labels: readonly (string | null)[]) => async () => ({
  kind: 'businesses' as const,
  response: {
    businesses: labels.map((label, index) => ({
      businessId: String(index + 1),
      businessNumber: `900000003${index}`,
      registeredAt: '2026-09-09T00:00:00Z',
      supplier: { kind: 'unobserved' as const },
      location: null,
      supplierLabel: label
    }))
  } as MyBusinessesV1Response
});
const readBoard = async () => ({ kind: 'board' as const, response: board });
const unreadBusinesses = async (): Promise<never> => {
  throw new Error('둘러보기는 등록 사업장을 읽지 않아야 한다');
};

/** 모든 사업장의 지역이 `unset`인 응답이다. */
const unsetBoard = (ids: readonly string[]) => async () => ({
  kind: 'board' as const,
  response: {
    ...board,
    rows: [],
    businessAreas: ids.map((id) => ({
      registeredBusinessId: id,
      source: 'unset' as const,
      eligibilityAreas: []
    }))
  }
});
/** eaT 명단에서 업체를 찾은 사업장 하나다. */
const linkedBusiness = async () => ({
  kind: 'businesses' as const,
  response: {
    businesses: [
      {
        businessId: '1',
        businessNumber: '9000000016',
        registeredAt: '2026-09-09T00:00:00Z',
        supplier: { kind: 'linked' as const, supplierPartyId: '7701' },
        location: null
      }
    ]
  } as MyBusinessesV1Response
});

// 둘러보기 응답은 사업장 지역을 싣지 않는다(서버가 `businessAreas`를 비운다).
const { businessAreas: _ownAreas, ...withoutAreas } = board;
const browsed: MyBidBoardV1Response = {
  ...withoutAreas,
  browse: {
    firm: { supplierPartyId: '7701', supplierLabel: '가나식품', businessNumber: '9000000016' },
    eligibilityAreas: [
      { codeValueId: '4901', code: '15653', scheme: 'eat:eligibility-area', label: '경남/김해시' }
    ]
  }
};

describe('넣을 공고 화면 조립', () => {
  test('권한이 없으면 forbidden, 조회가 실패하면 failed로 말하고 화면 전체를 오류로 만들지 않는다', async () => {
    const forbidden = await loadWorkPage({
      firm: null,
      readBoard: async () => ({ kind: 'forbidden' }),
      readBusinesses: listed(['가'])
    });
    expect(forbidden.screen).toEqual({ kind: 'forbidden' });
    const failed = await loadWorkPage({
      firm: null,
      readBoard: async () => {
        throw new Error('서버 장애');
      },
      readBusinesses: listed(['가'])
    });
    expect(failed.screen).toEqual({ kind: 'failed' });
  });

  test('등록한 사업장이 없으면 값 판 대신 그 상태를 말한다', async () => {
    expect(
      (await loadWorkPage({ firm: null, readBoard, readBusinesses: listed([]) })).screen
    ).toEqual({
      kind: 'no-business'
    });
  });

  test('사업장 목록을 못 읽어도 값은 감추지 않고 순번으로 부른다', async () => {
    const { screen } = await loadWorkPage({
      firm: null,
      readBoard,
      readBusinesses: async () => {
        throw new Error('조회 실패');
      }
    });
    expect(
      screen.kind === 'board' ? screen.month90.map((entry) => [entry.name, entry.value]) : null
    ).toEqual([
      ['1번 사업장', '88.641'],
      ['2번 사업장', '89.010']
    ]);
  });

  test('사업장 지역으로 고르지 않은 응답(관심 지역 미확인·사업장 지역 없음)은 내 공고로 그리지 않고 실패로 닫는다', async () => {
    const unconfirmed = await loadWorkPage({
      firm: null,
      readBoard: async () => ({
        kind: 'board',
        response: { regionPreference: 'unconfirmed', asOf: board.asOf, rows: [] }
      }),
      readBusinesses: listed(['가'])
    });
    expect(unconfirmed.screen).toEqual({ kind: 'failed' });
    const preference = await loadWorkPage({
      firm: null,
      readBoard: async () => ({ kind: 'board', response: withoutAreas }),
      readBusinesses: listed(['가'])
    });
    expect(preference.screen).toEqual({ kind: 'failed' });
  });

  test('모든 사업장의 지역을 모르면 번호가 명단에 있든 없든 빈 목록 대신 확인 중이라고 말한다', async () => {
    // 투찰 기록이 없는 처음 들어오는 업체도 받는다(#502 결정 4). `번호 다시 넣기`로 막지 않는다.
    const unobserved = await loadWorkPage({
      firm: null,
      readBoard: unsetBoard(['1']),
      readBusinesses: listed(['가'])
    });
    expect(unobserved.screen).toEqual({ kind: 'business-checking' });
    const checking = await loadWorkPage({
      firm: null,
      readBoard: unsetBoard(['1']),
      readBusinesses: linkedBusiness
    });
    expect(checking.screen).toEqual({ kind: 'business-checking' });
    const unread = await loadWorkPage({
      firm: null,
      readBoard: unsetBoard(['1']),
      readBusinesses: async () => {
        throw new Error('조회 실패');
      }
    });
    expect(unread.screen).toEqual({ kind: 'business-checking' });
    expect(unread.checkingSome).toEqual([]);
  });

  test('지역을 아는 사업장이 하나라도 있으면 그 지역 목록을 그리고 모르는 사업장 이름을 따로 낸다', async () => {
    const [known] = board.businessAreas ?? [];
    const mixed = async () => ({
      kind: 'board' as const,
      response: {
        ...board,
        businessAreas: [
          { ...known!, registeredBusinessId: '1' },
          { registeredBusinessId: '2', source: 'unset' as const, eligibilityAreas: [] }
        ]
      }
    });
    const view = await loadWorkPage({
      firm: null,
      readBoard: mixed,
      readBusinesses: listed(['오뚜기축산', '신성유통'])
    });
    expect(view.screen.kind).toBe('board');
    expect(view.checkingSome).toEqual(['신성유통']);
    // 상호가 없으면 바로 아래 값 칸과 같은 `N번 사업장`으로 부른다 — 번호로 부르면 고객이 어느 칸인지 맞추지 못한다.
    const unnamed = await loadWorkPage({
      firm: null,
      readBoard: mixed,
      readBusinesses: listed(['오뚜기축산', null])
    });
    expect(unnamed.checkingSome).toEqual(['2번 사업장']);
    expect(
      unnamed.screen.kind === 'board' ? unnamed.screen.month90.map((entry) => entry.name) : null
    ).toContain('2번 사업장');
    // 사업장 목록을 못 읽으면 지역 응답의 순서로 부른다.
    const unread = await loadWorkPage({
      firm: null,
      readBoard: mixed,
      readBusinesses: async () => {
        throw new Error('조회 실패');
      }
    });
    expect(unread.checkingSome).toEqual(['2번 사업장']);
  });

  test('응답과 사업장 목록이 오면 등록 순서대로 사업장 값을 싣고 둘러보기 줄은 없다', async () => {
    const view = await loadWorkPage({
      firm: null,
      readBoard,
      readBusinesses: listed(['오뚜기축산', '신성유통'])
    });
    expect(
      view.screen.kind === 'board' ? view.screen.month90.map((entry) => entry.name) : null
    ).toEqual(['오뚜기축산', '신성유통']);
    expect(view.browse).toBeNull();
  });
});

describe('운영자 업체 둘러보기 조립', () => {
  test('업체 하나를 둘러보면 등록 사업장을 읽지 않고 그 업체 이름과 혼자 넣는 값으로 그린다', async () => {
    const asked: (string | null)[] = [];
    const view = await loadWorkPage({
      firm: '7701',
      readBoard: async (firm) => {
        asked.push(firm);
        return { kind: 'board', response: browsed };
      },
      readBusinesses: unreadBusinesses
    });
    expect(asked).toEqual(['7701']);
    expect(view.screen.kind === 'board' ? view.screen.month90 : null).toEqual([
      { name: '가나식품', value: '88.641', reason: null }
    ]);
    expect(view.browse).toEqual({ name: '가나식품', market: '김해시 공고' });
  });

  test('업체 하나만 등록한 워크스페이스의 기본 화면과 그 업체 둘러보기의 하한 90 값이 같다', async () => {
    const own = await loadWorkPage({ firm: null, readBoard, readBusinesses: listed(['가나식품']) });
    const browse = await loadWorkPage({
      firm: '7701',
      readBoard: async () => ({ kind: 'board', response: browsed }),
      readBusinesses: unreadBusinesses
    });
    expect(own.screen.kind === 'board' ? own.screen.month90 : null).toEqual(
      browse.screen.kind === 'board' ? browse.screen.month90 : []
    );
  });

  test('주소의 업체 번호가 틀리면 묻지 않고, 서버가 그 업체를 모르면 둘러볼 업체 없음으로 말한다', async () => {
    const asked: (string | null)[] = [];
    const invalid = await loadWorkPage({
      firm: '청솔푸드',
      readBoard: async (firm) => {
        asked.push(firm);
        return { kind: 'board', response: browsed };
      },
      readBusinesses: unreadBusinesses
    });
    expect(invalid).toEqual({ screen: { kind: 'firm-not-found' }, browse: null, checkingSome: [] });
    expect(asked).toEqual([]);
    const unknown = await loadWorkPage({
      firm: '999',
      readBoard: async () => ({ kind: 'firm-not-found' }),
      readBusinesses: unreadBusinesses
    });
    expect(unknown).toEqual({ screen: { kind: 'firm-not-found' }, browse: null, checkingSome: [] });
  });

  test('둘러보기를 물었는데 응답에 둘러보기가 없으면 내 업체 값을 그 업체 값처럼 보이지 않게 실패로 닫는다', async () => {
    const view = await loadWorkPage({ firm: '7701', readBoard, readBusinesses: unreadBusinesses });
    expect(view).toEqual({ screen: { kind: 'failed' }, browse: null, checkingSome: [] });
  });
});
