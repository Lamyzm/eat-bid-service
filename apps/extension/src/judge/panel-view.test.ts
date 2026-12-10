import { describe, expect, test } from 'bun:test';

import type { BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';

import type { EatPageReading } from './eat-page';
import { formatPercent, formatWon, nextRequest, panelView, updateProgressOf, type PanelFacts } from './panel-view';

const FIRM = { businessNumber: '9000000016', name: '청솔푸드' };
const READING = { screen: 'bid', bidNo: 'E261204-702470-0', firm: FIRM, ability: { able: true }, amount: null, submission: { kind: 'none' } } as const;
/** 공고 목록처럼 상세가 아닌 화면이다. */
const LIST = { screen: null, bidNo: null, firm: FIRM, ability: null, amount: null, submission: null } as const;
const SIGNED_IN = { kind: 'signed-in', account: 't***@example.com' } as const;
const MATCHED = { kind: 'matched', businessId: '41', label: '청솔푸드' } as const;
const AUCTION = {
  auctionId: '2797346',
  displayBidNo: 'E261204-702470-0',
  organizationLabel: '김해수남고등학교',
  floorRate: { value: '90.000', unit: 'percentage-points' },
  closesAt: '2026-12-09T01:00:00Z',
} as const;
const answered = (response: BusinessBidValueV1Response) => ({ kind: 'answered', response }) as const;
const VALUE: BusinessBidValueV1Response = {
  state: 'evaluated',
  auction: AUCTION,
  value: {
    state: 'learned',
    version: '0123456789ab',
    position: { amount: { amount: '3532994.00', currency: 'KRW' }, baseRelativeRate: { value: '89.2170', unit: 'percentage-points' } },
  },
} as BusinessBidValueV1Response;

describe('패널이 묻는 순서', () => {
  test('세션 → 등록 목록 → 값 순서로 하나씩 묻고 다 모이면 멈춘다', () => {
    expect(nextRequest({ reading: READING, session: undefined })).toEqual({ kind: 'session' });
    expect(nextRequest({ reading: READING, session: SIGNED_IN })).toEqual({ kind: 'businesses', businessNumber: '9000000016' });
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED }))
      .toEqual({ kind: 'bid-value', businessId: '41', bidNo: 'E261204-702470-0' });
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) })).toEqual({ kind: 'none' });
  });

  test('로그아웃·첫 설정 전·eaT 로그인 안 함·등록 안 됨·공고번호 없음이면 값을 묻지 않는다', () => {
    const blocked: PanelFacts[] = [
      { reading: READING, session: { kind: 'signed-out' } },
      { reading: READING, session: { kind: 'needs-setup', account: null } },
      { reading: READING, session: { kind: 'unavailable' } },
      { reading: { ...READING, firm: null }, session: SIGNED_IN },
      { reading: null, session: SIGNED_IN },
      { reading: READING, session: SIGNED_IN, match: { kind: 'unregistered' } },
      { reading: LIST, session: SIGNED_IN, match: MATCHED },
    ];
    for (const facts of blocked) expect(nextRequest(facts)).toEqual({ kind: 'none' });
  });
});

describe('서버가 옛 확장을 막을 때(#488)', () => {
  const BLOCKED = { kind: 'update-required' } as const;

  test('막히면 세션·등록·값을 하나도 묻지 않는다', () => {
    expect(nextRequest({ compatibility: BLOCKED, reading: READING, session: undefined })).toEqual({ kind: 'none' });
    expect(nextRequest({ compatibility: { kind: 'supported' }, reading: READING, session: undefined })).toEqual({ kind: 'session' });
  });

  test('eaT 화면이 아니어도, 값을 이미 받았어도 업데이트 안내가 먼저다', () => {
    expect(panelView({ compatibility: BLOCKED, reading: null, session: undefined }).body).toEqual({ kind: 'update-required', progress: 'idle' });
    const answeredFacts: PanelFacts = { compatibility: BLOCKED, reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) };
    expect(panelView(answeredFacts).body).toEqual({ kind: 'update-required', progress: 'idle' });
  });

  test('업데이트를 누른 뒤 스토어 답에 따라 받는 중·아직 없음·확인 못 함을 가른다', () => {
    expect(updateProgressOf('update_available')).toBe('fetching');
    expect(updateProgressOf('no_update')).toBe('not-yet');
    for (const status of ['throttled', 'failed', undefined]) expect(updateProgressOf(status)).toBe('failed');
    const facts: PanelFacts = { compatibility: BLOCKED, reading: READING, session: undefined, update: 'not-yet' };
    expect(panelView(facts).body).toEqual({ kind: 'update-required', progress: 'not-yet' });
  });
});

describe('패널 한 장', () => {
  test('값이 오면 기초금액 대비 %와 원 금액을 보이고 공고 머리는 두지 않는다', () => {
    const view = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) });
    expect(view).toEqual({
      firmName: '청솔푸드',
      eatSignedIn: true,
      eatbidSignedIn: true,
      account: 't***@example.com',
      bidPlace: { screen: 'bid', ability: { able: true } },
      body: {
        kind: 'value',
        percent: '89.217',
        won: '3,532,994',
        copy: '3532994',
        // 이 읽기에는 금액 칸이 없어 넣기는 꺼지고 복사만 남는다.
        fill: null,
        result: null,
      },
    });
  });

  test('상태마다 시안의 몸을 고른다', () => {
    const body = (facts: PanelFacts) => panelView(facts).body.kind;
    expect(body({ reading: READING, session: undefined })).toBe('checking');
    expect(body({ reading: READING, session: { kind: 'signed-out' } })).toBe('eatbid-sign-in');
    expect(body({ reading: READING, session: { kind: 'needs-setup', account: null } })).toBe('eatbid-setup');
    expect(body({ reading: { ...READING, firm: null }, session: SIGNED_IN })).toBe('eat-sign-in');
    expect(body({ reading: READING, session: SIGNED_IN, match: { kind: 'unregistered' } })).toBe('unregistered');
    expect(body({ reading: LIST, session: SIGNED_IN, match: MATCHED })).toBe('not-detail');
    expect(body({ reading: null, session: SIGNED_IN })).toBe('not-eat-page');
    expect(body({ reading: READING, session: SIGNED_IN, match: MATCHED, value: { kind: 'forbidden' } })).toBe('forbidden');
    expect(body({ reading: READING, session: SIGNED_IN, match: MATCHED, value: { kind: 'unavailable' } })).toBe('unavailable');
  });

  test('값 없음 이유는 이용권 없음과 계산 전 둘로 가른다', () => {
    const reason = (response: BusinessBidValueV1Response) => {
      const view = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(response) });
      return view.body.kind === 'no-value' ? view.body.reason : view.body.kind;
    };
    expect(reason({ state: 'business-not-enabled', auction: AUCTION } as BusinessBidValueV1Response)).toBe('outside-pass');
    expect(reason({ state: 'evaluated', auction: AUCTION, value: null } as BusinessBidValueV1Response)).toBe('not-computed');
    expect(reason({ state: 'auction-not-found' })).toBe('not-computed');
    // 넣을 공고와 같은 값 칸(#533)이다. 이용권 없음만 이용권 밖이고 나머지 값 없음은 계산 전이다.
    expect(reason({ state: 'valued', auction: AUCTION, value: { state: 'no-pass' } } as BusinessBidValueV1Response)).toBe('outside-pass');
    expect(reason({ state: 'valued', auction: AUCTION, value: { state: 'not-computed' } } as BusinessBidValueV1Response)).toBe('not-computed');
    expect(reason({ state: 'valued', auction: AUCTION, value: { state: 'not-offered' } } as BusinessBidValueV1Response)).toBe('not-computed');
  });

  test('넣을 공고와 같은 값 칸이 서버가 고른 값이면 그 값을 그대로 보인다', () => {
    const view = panelView({
      reading: READING,
      session: SIGNED_IN,
      match: MATCHED,
      value: answered({
        state: 'valued',
        auction: AUCTION,
        value: {
          state: 'value',
          method: 'national-rule',
          position: { amount: { amount: '3574692.00', currency: 'KRW' }, baseRelativeRate: { value: '90.2700', unit: 'percentage-points' } },
        },
      } as BusinessBidValueV1Response),
    });
    expect(view.body).toMatchObject({ kind: 'value', percent: '90.27' });
  });

  test('eaT 탭이 아니면 로그인 상태와 상관없이 eaT 공고가 아니라고 한다', () => {
    expect(panelView({ reading: null, session: undefined }).body.kind).toBe('not-eat-page');
    expect(panelView({ reading: null, session: { kind: 'signed-out' } }).body.kind).toBe('not-eat-page');
  });

  test('eaT에 로그인하지 않았으면 업체 이름이 비고 eaT 칩이 꺼진다', () => {
    const view = panelView({ reading: { ...LIST, firm: null }, session: { kind: 'signed-out' } });
    expect(view.firmName).toBeNull();
    expect(view.eatSignedIn).toBe(false);
    expect(view.eatbidSignedIn).toBe(false);
    expect(view.account).toBeNull();
  });

  test('eaT 화면에서 이름을 못 읽었으면 등록의 원본 업체명을 보인다', () => {
    const view = panelView({ reading: { ...LIST, firm: { businessNumber: '9000000016', name: null } }, session: SIGNED_IN, match: MATCHED });
    expect(view.firmName).toBe('청솔푸드');
  });
});

describe('eaT가 사업자번호를 상세 화면에만 둘 때', () => {
  const LIST_SIGNED_IN = { ...LIST, firm: { businessNumber: null, name: '청솔푸드' } };

  test('목록 화면에서는 로그인 업체 이름만 보이고 공고 상세가 아니라고 하며 등록 목록을 묻지 않는다', () => {
    expect(nextRequest({ reading: LIST_SIGNED_IN, session: SIGNED_IN })).toEqual({ kind: 'none' });
    const view = panelView({ reading: LIST_SIGNED_IN, session: SIGNED_IN });
    expect(view.body.kind).toBe('not-detail');
    expect(view.eatSignedIn).toBe(true);
    expect(view.firmName).toBe('청솔푸드');
    expect(view.bidPlace).toBeNull();
  });

  test('상세 화면인데 사업자번호가 아직 없으면 확인 중으로 둔다', () => {
    const reading = { ...READING, firm: { businessNumber: null, name: '청솔푸드' } };
    expect(nextRequest({ reading, session: SIGNED_IN })).toEqual({ kind: 'none' });
    expect(panelView({ reading, session: SIGNED_IN }).body.kind).toBe('checking');
  });

  test('화면 종류와 eaT 판정을 패널에 넘긴다', () => {
    const closed = { ...READING, ability: { able: false, reason: '마감된 공고' } } as const;
    expect(panelView({ reading: closed, session: SIGNED_IN }).bidPlace).toEqual({ screen: 'bid', ability: { able: false, reason: '마감된 공고' } });
    const viewOnly = { ...READING, screen: 'view-only' } as const;
    expect(panelView({ reading: viewOnly, session: SIGNED_IN }).bidPlace).toEqual({ screen: 'view-only', ability: { able: true } });
  });
});

describe('금액 넣기와 넣은 뒤', () => {
  const FIELD = { contract: 'total', editable: true, value: '0', text: '0', bidRate: null } as const;
  const BID = { ...READING, amount: { baseAmount: '3960000', field: FIELD } };
  const facts = (reading: EatPageReading, filledBidNo?: string): PanelFacts =>
    ({ reading, session: SIGNED_IN, match: MATCHED, value: answered(VALUE), ...(filledBidNo === undefined ? {} : { filledBidNo }) });
  const valueBody = (view: ReturnType<typeof panelView>) => (view.body.kind === 'value' ? view.body : null);

  test('넣을 조건이 맞으면 그 공고번호와 원 금액으로 넣기를 켠다', () => {
    expect(valueBody(panelView(facts(BID)))?.fill).toEqual({ bidNo: 'E261204-702470-0', amount: '3532994' });
    expect(valueBody(panelView(facts(BID)))?.result).toBeNull();
  });

  test('넣기를 누른 공고에서만 다시 읽은 칸과 대조한다', () => {
    const filled = { ...BID, amount: { baseAmount: '3960000', field: { ...FIELD, value: '3532994', text: '3532994', bidRate: '89.217' } } };
    expect(valueBody(panelView(facts(filled)))?.result).toBeNull();
    expect(valueBody(panelView(facts(filled, 'E261204-702470-0')))?.result).toEqual({ state: 'filled', fieldAmount: '3532994', fieldRate: '89.217' });
    expect(valueBody(panelView(facts(BID, 'E261204-702470-0')))?.result).toEqual({ state: 'differs', fieldAmount: '0', fieldRate: '0' });
  });
});

describe('표기', () => {
  test('%는 소수 셋째 자리까지 남기고 그 뒤의 0만 걷는다', () => {
    expect(formatPercent('89.2170')).toBe('89.217');
    expect(formatPercent('89.2175')).toBe('89.2175');
    expect(formatPercent('89.0000')).toBe('89.000');
    expect(formatPercent('90.000', 0)).toBe('90');
    expect(formatPercent('87.745', 0)).toBe('87.745');
  });

  test('원 금액은 세 자리마다 쉼표를 넣고 0뿐인 소수는 걷는다', () => {
    expect(formatWon('3532994.00')).toBe('3,532,994');
    expect(formatWon('994.00')).toBe('994');
    expect(formatWon('1000.50')).toBe('1,000.50');
  });

});
