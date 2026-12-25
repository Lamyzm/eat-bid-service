import { describe, expect, test } from 'bun:test';

import type { BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';
import { canonicalDecimal, floorRate, Temporal } from '@eatbid/domain';

import type { EatPageReading } from './eat-page';
import { nextRequest as ask, updateProgressOf, type PanelFacts } from './panel-facts';
import { panelView as viewOf } from './panel-view';
import { formatPercent, formatWon } from './value-format';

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
const MATCHED = { kind: 'matched', businessId: '41', label: '해들푸드' } as const;
const AUCTION = {
  auctionId: '2797346',
  displayBidNo: 'E261204-702470-0',
  organizationLabel: '가온중학교',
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
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE) }))
      .toEqual({ kind: 'panel-notice', businessId: '41', bidNo: 'E261204-702470-0' });
    expect(nextRequest({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(VALUE), record: { kind: 'unsupported' } })).toEqual({ kind: 'none' });
  });

  test('로그아웃·첫 설정 전·eaT 로그인 안 함·등록 안 됨·공고번호 없음이면 값을 묻지 않는다', () => {
    const blocked: Facts[] = [
      { reading: READING, session: { kind: 'signed-out' } },
      { reading: READING, session: { kind: 'needs-setup', account: null } },
      { reading: READING, session: { kind: 'unavailable', referenceId: null } },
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
  test('값이 오면 기초금액 대비 %와 원 금액을 보이고 그 아래 공고 확인표를 둔다', () => {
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
        // 옛 갈래(`evaluated`)에는 모델 목록이 없다.
        models: null,
      },
      // 기초금액은 eaT 화면에서 읽은 값이라 이 읽기(금액 쪽 없음)에서는 모른다. 마감은 한국 시각이다.
      notice: {
        auctionId: '2797346',
        school: '가온중학교',
        title: null,
        baseAmount: null,
        closes: '12-09 10:00, 3일 0시간 남음',
        bidNo: 'E261204-702470-0',
        floorRate: '90%',
        bidders: null,
      },
      // 공고 기록을 아직 묻는 중이라 칸의 자리만 지킨다.
      past: { state: 'pending' },
    });
  });

  test('확인표는 eaT 공고 상세에서만 두고 Server가 모르는 칸은 비운다', () => {
    const withAmount = { ...READING, amount: { baseAmount: '3960000', field: null } } as const;
    // 불러오는 중에도 지금 화면에서 읽은 것은 바로 보인다.
    expect(panelView({ reading: withAmount, session: undefined }).notice).toMatchObject({ baseAmount: '3,960,000원', school: null, closes: null });
    expect(panelView({ reading: LIST, session: SIGNED_IN }).notice).toBeNull();
    // 로그인 전에는 eaT에서 읽은 공고번호·기초금액만 안다.
    expect(panelView({ reading: withAmount, session: { kind: 'signed-out' } }).notice).toEqual({
      auctionId: null, school: null, title: null, baseAmount: '3,960,000원', closes: null, bidNo: 'E261204-702470-0', floorRate: null, bidders: null,
    });
    const titled = { ...VALUE, auction: { ...AUCTION, title: '2027년 1월 육류 구매', closesAt: '2027-01-04T02:30:00Z' } } as BusinessBidValueV1Response;
    expect(panelView({ reading: withAmount, session: SIGNED_IN, match: MATCHED, value: answered(titled) }).notice).toMatchObject({
      title: '2027년 1월 육류 구매', baseAmount: '3,960,000원', closes: '2027-01-04 11:30, 29일 1시간 남음',
    });
    // 열린 공고에 없는 번호면 다른 공고의 사실을 끼우지 않고 eaT에서 읽은 것만 둔다.
    expect(panelView({ reading: withAmount, session: SIGNED_IN, match: MATCHED, value: answered({ state: 'auction-not-found' }) }).notice)
      .toMatchObject({ auctionId: null, school: null, floorRate: null, bidNo: 'E261204-702470-0' });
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
    expect(view.body).toMatchObject({ kind: 'value', percent: '90.27' });
  });

  test('모델 목록이 오면 이번 달 선정과 이유, 등록부 순서의 모델 줄을 사전 글로 넘긴다(ADR 0124)', () => {
    const rate = (value: string) => ({ amount: { amount: '3532994.00', currency: 'KRW' }, baseRelativeRate: { value, unit: 'percentage-points' } });
    const response = {
      state: 'valued',
      auction: AUCTION,
      value: { state: 'value', method: 'learned', position: rate('89.2170') },
      valueModels: {
        registeredBusinessId: '41',
        selection: {
          modelId: 'k2',
          reason: 'kept',
          windowFrom: '2026-06',
          windowTo: '2026-11',
          ruleVersion: 'sel-2026-12-16',
          scoreComputedAt: '2026-12-01T00:10:00Z',
        },
        windowAuctions: 44,
        models: [
          { modelId: 'k2', value: rate('89.2170'), windowWins: 12 },
          { modelId: 'v6', value: rate('88.5859'), windowWins: 16 },
          { modelId: 'b0', value: rate('89.4009'), windowWins: 12 },
        ],
      },
    } as BusinessBidValueV1Response;
    const view = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered(response) });
    expect(view.body.kind === 'value' ? view.body.models : null).toEqual({
      selectedName: 'K2',
      // 1등 V6 16건과 지난달 선정 K2 12건의 차이 4건, 변경 기준은 내림(1.5 × √16) + 1 = 7건이다.
      reasonText: '지난달과 같아요. 1등 V6이 낙찰 4건 앞서지만, 7건 이상 앞서야 바꿔요',
      title: '모델 3개',
      noRecord: false,
      basisText: '낙찰 건수는 넣은 공고 44건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요',
      lines: [
        { modelId: 'k2', name: 'K2', description: '전국 공고로 배운 신경망이 공고마다 고른 값', percent: '89.217', winsText: '12건', selected: true },
        {
          modelId: 'v6',
          name: 'V6',
          description: '이 사업장 지난 공고를 바탕으로, 공고마다 기초금액과 참여 업체 수에 맞춰 고른 값',
          // 넷째 자리는 큰 값처럼 버린다(반올림하면 88.586).
          percent: '88.585',
          winsText: '16건',
          selected: false,
        },
        {
          modelId: 'b0',
          name: 'B0',
          description: '이 사업장 지난 석 달 공고를 바탕으로 정해, 이번 달 모든 공고에 똑같이 쓰는 값',
          percent: '89.4',
          winsText: '12건',
          selected: false,
        },
      ],
    });
    // 서버가 모델 목록을 싣지 못했으면(null) 지어내지 않고 값 판만 그린다.
    const without = panelView({ reading: READING, session: SIGNED_IN, match: MATCHED, value: answered({ ...response, valueModels: null } as BusinessBidValueV1Response) });
    expect(without.body).toMatchObject({ kind: 'value', models: null });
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
    expect(nextRequest({ reading: LIST_SIGNED_IN, session: SIGNED_IN })).toEqual({ kind: 'none' });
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

  test('넣기를 누른 공고에서만 다시 읽은 칸과 대조한다', () => {
    const filled = { ...BID, amount: { baseAmount: '3960000', field: { ...FIELD, value: '3532994', text: '3532994', bidRate: '89.217' } } };
    expect(valueBody(panelView(facts(filled)))?.result).toBeNull();
    expect(valueBody(panelView(facts(filled, DONE)))?.result).toEqual({ state: 'filled', fieldAmount: '3532994', fieldRate: '89.217' });
    expect(valueBody(panelView(facts(BID, DONE)))?.result).toEqual({ state: 'differs', fieldAmount: '0', fieldRate: '0' });
    expect(valueBody(panelView(facts(BID, { ...DONE, outcome: 'refused' })))?.result).toEqual({ state: 'failed' });
  });

  test('복사 결과는 지금 보이는 금액을 복사했을 때만 붙인다', () => {
    const copied = (text: string, outcome: 'done' | 'failed') => valueBody(panelView({ ...facts(BID), copyAttempt: { text, outcome } }))?.copied;
    expect(valueBody(panelView(facts(BID)))?.copied).toBeNull();
    expect(copied('3532994', 'done')).toBe('done');
    expect(copied('3532994', 'failed')).toBe('failed');
    expect(copied('3489830', 'done')).toBeNull();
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
