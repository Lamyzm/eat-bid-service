import { describe, expect, test } from 'bun:test';

import type { BusinessBidValueV1Response, MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';
import { canonicalDecimal, floorRate, Temporal } from '@eatbid/domain';

import type { EatPageReading } from './eat-page';
import { nextRequest as ask, updateProgressOf, type PanelFacts } from './panel-facts';
import { panelView as viewOf } from './panel-view';
import { formatWon } from './value-format';

const NOW = Temporal.ZonedDateTime.from('2026-12-06T10:00:00+09:00[Asia/Seoul]');
/** 지금 시각은 판정과 무관한 칸이라 시험마다 쓰지 않고 여기서 채운다. */
type Facts = Omit<PanelFacts, 'now'>;
const nextRequest = (facts: Facts) => ask({ ...facts, now: NOW });
const panelView = (facts: Facts) => viewOf({ ...facts, now: NOW });

const FIRM = { businessNumber: '9000000016', name: '해들푸드' };
const READING = { screen: 'bid', bidNo: 'E261204-702470-0', firm: FIRM, ability: { able: true }, amount: null, submission: { kind: 'none' } } as const;
/** 공고 목록처럼 상세가 아닌 화면이다. */
const LIST = { screen: null, bidNo: null, firm: FIRM, ability: null, amount: null, submission: null } as const;
const SIGNED_IN = { kind: 'signed-in', account: 't***@example.com' } as const;
const MATCHED = { kind: 'matched', businessId: '41', label: '해들푸드', businesses: [{ businessId: '41', label: '해들푸드' }] } as const;
const AUCTION = {
  auctionId: '2797346',
  displayBidNo: 'E261204-702470-0',
  organizationLabel: '가온중학교',
  floorRate: { value: '90.000', unit: 'percentage-points' },
  closesAt: '2026-12-09T01:00:00Z',
} as const;
const answered = (response: BusinessBidValueV1Response) => ({ kind: 'answered', response }) as const;
/** 공고 기록이다. 공고 사실은 값 응답과 같은 공고다. */
const record = (response: object): NonNullable<PanelFacts['record']> => ({
  kind: 'answered',
  response: {
    auction: { ...AUCTION, title: '2026년 12월 육류 구매', baseAmount: { amount: '5680000.00', currency: 'KRW' }, openedAt: null }, pastAwards: null, ...response,
  } as unknown as MyPanelNoticeV1Response,
});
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
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) }))
      .toEqual({ kind: 'panel-notice', businessId: '41', bidNo: 'E261204-702470-0', recentYear: true });
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE), record: { kind: 'unsupported' } })).toEqual({ kind: 'none' });
  });

  test('공고를 열지 않은 화면에서는 값 대신 오늘 넣을 공고를 한 번 묻는다', () => {
    const noNotice: Facts[] = [
      { reading: null, session: SIGNED_IN },
      { reading: { ...READING, firm: null }, session: SIGNED_IN },
      { reading: { ...LIST, firm: { businessNumber: null, name: '해들푸드' } }, session: SIGNED_IN },
      { reading: READING, session: SIGNED_IN, match: { kind: 'unregistered' } },
      { reading: LIST, session: SIGNED_IN, match: MATCHED },
    ];
    for (const facts of noNotice) {
      expect(nextRequest(facts)).toEqual({ kind: 'panel-today' });
      expect(nextRequest({ ...facts, today: { kind: 'unsupported' } })).toEqual({ kind: 'none' });
    }
  });

  test('최근 1년을 이미 받은 사업장이면 공고 기록만 묻고, 이용권이 없어도 기록은 묻는다', () => {
    const base: Facts = { reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) };
    expect(nextRequest({ ...base, recentYear: {} as NonNullable<Facts['recentYear']> })).toMatchObject({ kind: 'panel-notice', recentYear: false });
    const noPass = { state: 'valued', auction: AUCTION, value: { state: 'no-pass' } } as BusinessBidValueV1Response;
    expect(nextRequest({ ...base, value: answered(noPass), pass: { state: 'none' } }).kind).toBe('panel-notice');
  });

  test('로그아웃·첫 설정 전·세션 실패·막힌 계정이면 아무것도 더 묻지 않는다', () => {
    const blocked: Facts[] = [
      { reading: READING, session: { kind: 'signed-out' } },
      { reading: READING, session: { kind: 'needs-setup', account: null } },
      { reading: READING, session: { kind: 'unavailable', referenceId: null } },
      { reading: null, session: { kind: 'signed-out' } },
      { reading: READING, session: SIGNED_IN, match: { kind: 'forbidden' } },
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
    const answeredFacts: Facts = { compatibility: BLOCKED, reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) };
    expect(panelView(answeredFacts).body).toEqual({ kind: 'update-required', progress: 'idle' });
  });

  test('업데이트를 누른 뒤 스토어 답에 따라 받는 중·아직 없음·확인 못 함을 가른다', () => {
    expect(updateProgressOf('update_available')).toBe('fetching');
    expect(updateProgressOf('no_update')).toBe('not-yet');
    for (const status of ['throttled', 'failed', undefined]) expect(updateProgressOf(status)).toBe('failed');
    const facts: Facts = { compatibility: BLOCKED, reading: READING, session: undefined, update: 'not-yet' };
    expect(panelView(facts).body).toEqual({ kind: 'update-required', progress: 'not-yet' });
  });
});

describe('패널 한 장', () => {
  test('값이 오면 기초금액 대비 %와 원 금액을 보이고 아래 칸의 자리를 지킨다', () => {
    const view = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) });
    expect(view).toEqual({
      firmName: '해들푸드',
      today: NOW.toPlainDate(),
      eatSignedIn: true,
      eatbidSignedIn: true,
      account: 't***@example.com',
      bidPlace: { screen: 'bid', ability: { able: true } },
      body: {
        kind: 'value',
        percent: '89.217',
        won: '3,532,994',
        copy: '3532994',
        copied: null,
        // 이 읽기에는 금액 칸이 없어 넣기는 꺼지고 복사만 남는다.
        fill: null,
        result: null,
        passEnding: null,
      },
      // 기초금액은 eaT 화면에서 읽은 값이라 이 읽기(금액 쪽 없음)에서는 모른다. 마감은 한국 시각이다.
      notice: {
        bidNo: 'E261204-702470-0',
        auctionId: '2797346',
        name: '가온중학교',
        hint: '가온중학교, E261204-702470-0',
        status: { lead: '마감까지', strong: '3일 0시간' },
        closes: '12-09 10:00',
        floor: '하한율 90%',
        details: ['하한율 90%'],
      },
      // 공고 기록을 아직 묻는 중이라 칸의 자리만 지킨다. 사업장이 하나라 넣은 사업장 칸은 없다.
      past: { state: 'pending' },
      firms: null,
      year: { state: 'pending' },
      todayNotices: null,
    });
  });

  test('공고 머리는 eaT 공고 상세에서만 두고 모르는 것은 적지 않는다', () => {
    const withAmount = { ...READING, amount: { baseAmount: '3960000', field: null } } as const;
    // 불러오는 중에도 지금 화면에서 읽은 것은 바로 보인다.
    expect(panelView({ reading: withAmount, session: undefined }).notice).toEqual({
      bidNo: 'E261204-702470-0', auctionId: null, name: '지금 보는 공고', hint: 'E261204-702470-0', status: null, closes: null, floor: null, details: ['기초금액 3,960,000원'],
    });
    // 로그인이나 등록이 먼저인 화면에는 공고 머리를 두지 않는다.
    expect(panelView({ reading: LIST, session: SIGNED_IN }).notice).toBeNull();
    expect(panelView({ reading: withAmount, session: { kind: 'signed-out' } }).notice).toBeNull();
    const titled = { ...VALUE, auction: { ...AUCTION, title: '2027년 1월 육류 구매', closesAt: '2027-01-04T02:30:00Z' } } as BusinessBidValueV1Response;
    expect(panelView({ reading: withAmount, session: SIGNED_IN, match: MATCHED, value: answered(titled) }).notice).toMatchObject({
      name: '가온중학교', hint: '가온중학교, 2027년 1월 육류 구매, E261204-702470-0', closes: '2027-01-04 11:30', status: { lead: '마감까지', strong: '29일 1시간' },
    });
    // 열린 공고에 없는 번호면 다른 공고의 사실을 끼우지 않고 eaT에서 읽은 것만 둔다.
    expect(panelView({ reading: withAmount, session: SIGNED_IN, match: MATCHED, value: answered({ state: 'auction-not-found' }) }).notice)
      .toMatchObject({ bidNo: 'E261204-702470-0', auctionId: null, name: '지금 보는 공고', details: ['기초금액 3,960,000원'] });
  });

  test('공고 머리의 오른쪽 말은 공고가 어디까지 왔는지를 따른다', () => {
    const notice = (response: object, value: BusinessBidValueV1Response = { state: 'auction-not-found' }) =>
      panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(value), record: record(response) }).notice;
    expect(notice({ state: 'waiting', bid: null, eatbid: { state: 'none', reason: 'not-computed' } })?.status).toEqual({ lead: null, strong: '명단 나오기 전' });
    const opened = notice({ state: 'opened', outcome: 'failed', floor: null, bidderCount: 27, belowFloorCount: 4, own: null, winner: null, runnerUp: null, eatbid: { state: 'none', reason: 'not-computed' } });
    expect(opened?.status).toEqual({ lead: null, strong: '명단 공개' });
    expect(opened?.details).toEqual(['하한율 90%', '참여 업체 수 27곳']);
    expect(notice({ state: 'cancelled' })?.status).toBeNull();
    expect(notice({ state: 'open', itemLabel: '육류' }, VALUE)?.details).toEqual(['육류', '하한율 90%', '기초금액 5,680,000원']);
    // 패널을 열어 둔 채 마감이 지났다.
    const past = { ...VALUE, auction: { ...AUCTION, closesAt: '2026-12-06T00:59:00Z' } } as BusinessBidValueV1Response;
    expect(notice({ state: 'open' }, past)?.status).toEqual({ lead: null, strong: '마감' });
  });

  test('상태마다 시안의 몸을 고른다', () => {
    const body = (facts: Facts) => panelView(facts).body.kind;
    expect(body({ reading: READING, session: undefined })).toBe('checking');
    expect(body({ reading: READING, session: { kind: 'signed-out' } })).toBe('eatbid-sign-in');
    expect(body({ reading: READING, session: { kind: 'needs-setup', account: null } })).toBe('eatbid-setup');
    expect(body({ reading: { ...READING, firm: null }, session: SIGNED_IN })).toBe('eat-sign-in');
    expect(body({ reading: READING, session: SIGNED_IN, match: { kind: 'unregistered' } })).toBe('unregistered');
    expect(body({ reading: LIST, session: SIGNED_IN, match: MATCHED })).toBe('eat-open-detail');
    expect(body({ reading: null, session: SIGNED_IN })).toBe('eat-open-detail');
    expect(body({ reading: READING, session: SIGNED_IN, match: MATCHED, value: { kind: 'forbidden' } })).toBe('forbidden');
    expect(body({ reading: READING, session: SIGNED_IN, match: MATCHED, value: { kind: 'unavailable', referenceId: null } })).toBe('unavailable');
  });

  test('서버가 실패에 요청 번호를 실어 보냈으면 그 번호를 참조 번호로 넘긴다', () => {
    const facts: Facts = { reading: READING, session: SIGNED_IN, match: MATCHED, value: { kind: 'unavailable', referenceId: 'req-7f3a' } };
    expect(panelView(facts).body).toEqual({ kind: 'unavailable', referenceId: 'req-7f3a' });
  });

  test('불러오는 중이 마감을 넘기면 계속 도는 표지 대신 실패를 보인다', () => {
    expect(panelView({ reading: READING, session: undefined, stalled: true }).body).toEqual({ kind: 'unavailable', referenceId: null });
    // 이미 답이 온 상태는 마감과 상관없이 그대로다.
    expect(panelView({ reading: READING, session: { kind: 'signed-out' }, stalled: true }).body.kind).toBe('eatbid-sign-in');
  });

  test('값 없음은 상태 사전의 네 표지로 가른다', () => {
    const state = (response: BusinessBidValueV1Response, pass?: PanelFacts['pass']) => {
      const shown = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(response), ...(pass === undefined ? {} : { pass }) });
      return shown.body.kind === 'no-value' ? shown.body.state : shown.body.kind;
    };
    const cell = (value: object) => ({ state: 'valued', auction: AUCTION, value }) as BusinessBidValueV1Response;
    expect(state(cell({ state: 'not-computed' }))).toEqual({ code: 'value.not-yet', schoolName: '가온중학교' });
    expect(state({ state: 'evaluated', auction: AUCTION, value: null } as BusinessBidValueV1Response))
      .toEqual({ code: 'value.not-yet', schoolName: '가온중학교' });
    // 못 찾은 공고는 마감된 공고일 수 있어 기록이 올 때까지 불러오는 중이고, 기록을 주지 않는 옛 서버면 계산 전이다.
    expect(state({ state: 'auction-not-found' })).toBe('checking');
    const unseen = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered({ state: 'auction-not-found' }), record: { kind: 'unsupported' } });
    expect(unseen.body).toEqual({ kind: 'no-value', state: { code: 'value.not-yet', schoolName: null } });
    // 기록을 읽다 실패했으면 계산 전이라고 말하지 않고 다시 부르게 한다.
    const failed = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered({ state: 'auction-not-found' }), record: { kind: 'unavailable', referenceId: '3f9a-21c7' } });
    expect(failed.body).toEqual({ kind: 'unavailable', referenceId: '3f9a-21c7' });
    expect(state(cell({ state: 'not-offered' })))
      .toEqual({ code: 'value.not-offered', schoolName: '가온중학교', floorRate: floorRate(canonicalDecimal('90.000', 3)) });
  });

  test('이용권이 없으면 기간을 물어 받은 적 없음과 끝남을 가른다', () => {
    const noPass = { state: 'valued', auction: AUCTION, value: { state: 'no-pass' } } as BusinessBidValueV1Response;
    const base: Facts = { reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(noPass) };
    expect(nextRequest(base)).toEqual({ kind: 'pass' });
    const state = (pass: PanelFacts['pass']) => {
      const body = panelView({ ...base, pass }).body;
      return body.kind === 'no-value' ? body.state : body.kind;
    };
    expect(state({ state: 'none' })).toEqual({ code: 'value.pass-waiting' });
    expect(state({ state: 'ended', expiresOn: '2026-12-01' })).toEqual({ code: 'value.pass-ended', expiresOn: Temporal.PlainDate.from('2026-12-01') });
    // 기간을 확인하지 못했으면 만료일 없이 `이용권 만료`를 말할 수 없어 받은 적 없음으로 둔다.
    expect(state({ state: 'unknown' })).toEqual({ code: 'value.pass-waiting' });
    // 옛 꼴의 받지 않는 사업장도 같은 표지다.
    const old = panelView({ ...base, value: answered({ state: 'business-not-enabled', auction: AUCTION } as BusinessBidValueV1Response), pass: { state: 'none' } });
    expect(old.body).toEqual({ kind: 'no-value', state: { code: 'value.pass-waiting' } });
  });

  test('값과 함께 이용권 만료가 7일 안이면 그 날을 넘기고 아니면 비운다', () => {
    const valued = {
      state: 'valued',
      auction: AUCTION,
      value: {
        state: 'value',
        method: 'national-rule',
        position: { amount: { amount: '3574692.00', currency: 'KRW' }, baseRelativeRate: { value: '90.2700', unit: 'percentage-points' } },
      },
    } as BusinessBidValueV1Response;
    const base: Facts = { reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(valued) };
    expect(nextRequest(base)).toEqual({ kind: 'pass' });
    const ending = (pass: PanelFacts['pass']) => {
      const body = panelView({ ...base, pass }).body;
      return body.kind === 'value' ? body.passEnding : body.kind;
    };
    expect(ending({ state: 'active', expiresOn: '2026-12-15', endingSoon: true })).toEqual(Temporal.PlainDate.from('2026-12-15'));
    expect(ending({ state: 'active', expiresOn: '2027-01-10', endingSoon: false })).toBeNull();
    expect(ending({ state: 'unknown' })).toBeNull();
    expect(nextRequest({ ...base, pass: { state: 'unknown' } }).kind).toBe('panel-notice');
  });

  test('계산 전·이 공고 값 없음이면 이용권 기간을 묻지 않는다', () => {
    for (const value of [{ state: 'not-computed' }, { state: 'not-offered' }]) {
      const response = { state: 'valued', auction: AUCTION, value } as BusinessBidValueV1Response;
      expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(response) }).kind).toBe('panel-notice');
    }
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
    expect(view.body).toMatchObject({ kind: 'value', percent: '90.270' });
  });

  test('eaT 탭이 아니면 로그인 상태와 상관없이 공고 상세를 열라고 한다', () => {
    expect(panelView({ reading: null, session: undefined }).body.kind).toBe('eat-open-detail');
    expect(panelView({ reading: null, session: { kind: 'signed-out' } }).body.kind).toBe('eat-open-detail');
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
    expect(view.firmName).toBe('해들푸드');
  });
});

describe('eaT가 사업자번호를 상세 화면에만 둘 때', () => {
  const LIST_SIGNED_IN = { ...LIST, firm: { businessNumber: null, name: '해들푸드' } };

  test('목록 화면에서는 로그인 업체 이름만 보이고 공고 상세를 열라고 하며 등록 목록을 묻지 않는다', () => {
    expect(nextRequest({ reading: LIST_SIGNED_IN, session: SIGNED_IN }).kind).toBe('panel-today');
    const view = panelView({ reading: LIST_SIGNED_IN, session: SIGNED_IN });
    expect(view.body.kind).toBe('eat-open-detail');
    expect(view.eatSignedIn).toBe(true);
    expect(view.firmName).toBe('해들푸드');
    expect(view.bidPlace).toBeNull();
  });

  test('상세 화면인데 사업자번호가 아직 없으면 확인 중으로 둔다', () => {
    const reading = { ...READING, firm: { businessNumber: null, name: '해들푸드' } };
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
  const facts = (reading: EatPageReading, fillAttempt?: Facts['fillAttempt']): Facts =>
    ({ reading, session: SIGNED_IN, match: MATCHED, value: answered(VALUE), ...(fillAttempt === undefined ? {} : { fillAttempt }) });
  const DONE = { bidNo: 'E261204-702470-0', amount: '3532994', outcome: 'done' } as const;
  const valueBody = (view: ReturnType<typeof panelView>) => (view.body.kind === 'value' ? view.body : null);

  test('넣을 조건이 맞으면 그 공고번호와 원 금액으로 넣기를 켠다', () => {
    expect(valueBody(panelView(facts(BID)))?.fill).toEqual({ bidNo: 'E261204-702470-0', amount: '3532994' });
    expect(valueBody(panelView(facts(BID)))?.result).toBeNull();
  });

  test('칸에 금액이 있으면 넣기를 누르지 않았어도 추천과 견주고, 빈 칸은 견주지 않는다', () => {
    const typed = (value: string, bidRate: string) => ({ ...BID, amount: { baseAmount: '3960000', field: { ...FIELD, value, text: value, bidRate } } });
    const same = { state: 'filled', fieldAmount: '3532994', gap: null } as const;
    expect(valueBody(panelView(facts(typed('3532994', '89.217'))))?.result).toEqual(same);
    expect(valueBody(panelView(facts(typed('3532994', '89.217'), DONE)))?.result).toEqual(same);
    expect(valueBody(panelView(facts(typed('3532995', '89.217'))))?.result).toMatchObject({ state: 'differs', gap: { side: 'above', won: '1원' } });
    expect(valueBody(panelView(facts(BID)))?.result).toBeNull();
    expect(valueBody(panelView(facts(BID, DONE)))?.result).toMatchObject({ state: 'differs', fieldAmount: '0', gap: { side: 'below', won: '3,532,994원' } });
    expect(valueBody(panelView(facts(BID, { ...DONE, outcome: 'refused' })))?.result).toEqual({ state: 'failed' });
    // 못 넣은 뒤 손으로 같은 금액을 붙여 넣었으면 못 넣었다고 하지 않는다.
    expect(valueBody(panelView(facts(typed('3532994', '89.217'), { ...DONE, outcome: 'refused' })))?.result).toEqual(same);
  });

  test('복사 결과는 지금 보이는 금액을 복사했을 때만 붙인다', () => {
    const copied = (text: string, outcome: 'done' | 'failed') => valueBody(panelView({ ...facts(BID), copyAttempt: { text, outcome } }))?.copied;
    expect(valueBody(panelView(facts(BID)))?.copied).toBeNull();
    expect(copied('3532994', 'done')).toBe('done');
    expect(copied('3532994', 'failed')).toBe('failed');
    expect(copied('3489830', 'done')).toBeNull();
  });
});

describe('넣은 공고와 아래 칸', () => {
  const TWO = { ...MATCHED, businesses: [{ businessId: '41', label: '해들푸드' }, { businessId: '42', label: '여우비축산' }] } as const;
  const entered = (won: string | null): EatPageReading => ({
    ...READING,
    amount: { baseAmount: '3960000', field: null },
    ability: { able: false, reason: '이미 응찰한 공고입니다.' },
    submission: won === null ? null : { kind: 'submitted', won },
  });
  const base = (reading: EatPageReading, over: Partial<Facts> = {}): Facts => ({ reading, session: SIGNED_IN, match: TWO, value: answered(VALUE), ...over });

  test('넣은 값을 크게 두고 추천이 같은지 다른지 가른다', () => {
    expect(panelView(base(entered('3532994'))).body).toMatchObject({ kind: 'mine', tag: '넣음', entered: { percent: '89.217', won: '3,532,994' }, advice: { state: 'same' }, copy: '3532994', copied: null });
    // 복사한 결과는 그 금액을 복사했을 때만 붙는다.
    expect(panelView({ ...base(entered('3532994')), copyAttempt: { text: '3532994', outcome: 'done' } }).body).toMatchObject({ copied: 'done' });
    expect(panelView({ ...base(entered('3532994')), copyAttempt: { text: '1', outcome: 'done' } }).body).toMatchObject({ copied: null });
    expect(panelView(base(entered('3500000'))).body).toMatchObject({ entered: { percent: '88.383' }, advice: { state: 'value', percent: '89.217', won: '3,532,994' } });
  });

  test('eaT가 투찰은 받았다는데 금액을 못 읽었으면 넣지 않은 공고로 보이지 않는다', () => {
    const view = panelView(base(entered(null), { record: record({ state: 'open', enteredBusinessIds: [] }) }));
    expect(view.body).toMatchObject({ kind: 'mine', entered: null, advice: { state: 'value' } });
    expect(view.firms).toMatchObject({ count: 1 });
  });

  test('이용권이 없어도 넣은 값과 아래 칸은 보이고 추천 자리에만 까닭을 적는다', () => {
    const noPass = answered({ state: 'valued', auction: AUCTION, value: { state: 'no-pass' } } as BusinessBidValueV1Response);
    const none = record({ state: 'open', pass: 'none', pastAwards: { rows: [] }, enteredBusinessIds: ['42'] });
    const view = panelView(base(entered('3500000'), { value: noPass, pass: { state: 'none' }, record: none }));
    expect(view.body).toMatchObject({ kind: 'mine', entered: { won: '3,500,000' }, advice: { state: 'missing', reason: '이용권 없음' }, copy: null });
    expect(view.past).toEqual({ state: 'none' });
    expect(view.firms).toMatchObject({ count: 2 });
    expect(panelView(base(READING, { value: noPass, pass: { state: 'none' }, record: none })).body).toEqual({ kind: 'no-value', state: { code: 'value.pass-waiting' } });
  });

  test('개찰한 공고에는 넣은 사업장 칸을 두지 않고, 읽지 못한 공고에는 아래 칸을 하나도 두지 않는다', () => {
    const opened = record({ state: 'opened', outcome: 'failed', floor: null, bidderCount: 3, belowFloorCount: 0, own: null, winner: null, runnerUp: null, eatbid: { state: 'none', reason: 'not-computed' } });
    expect(panelView(base(READING, { value: answered({ state: 'auction-not-found' }), record: opened })).firms).toBeNull();
    expect(panelView(base(READING, { value: { kind: 'unavailable', referenceId: null } }))).toMatchObject({ past: null, firms: null, year: null });
  });

  test('오늘 넣을 공고는 로그인한 계정의 공고를 열지 않은 화면에만 있다', () => {
    const shown = (facts: Facts) => panelView(facts).todayNotices;
    expect(shown({ reading: null, session: undefined })).toEqual({ state: 'pending' });
    expect(shown({ reading: null, session: SIGNED_IN, today: { kind: 'unavailable', referenceId: null } })).toEqual({ state: 'failed' });
    expect(shown({ reading: null, session: { kind: 'signed-out' } })).toBeNull();
    expect(shown(base(READING))).toBeNull();
  });
});

describe('표기', () => {
  test('원 금액은 세 자리마다 쉼표를 넣고 0뿐인 소수는 걷는다', () => {
    expect(formatWon('3532994.00')).toBe('3,532,994');
    expect(formatWon('994.00')).toBe('994');
    expect(formatWon('1000.50')).toBe('1,000.50');
  });
});
