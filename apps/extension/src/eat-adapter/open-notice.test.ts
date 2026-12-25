import { describe, expect, test } from 'bun:test';

import type { EatTabState } from '../judge/open-notice';
import { createNoticeOpener } from './open-notice';

const NOTICE = '900000000001';
const OTHER = '900000000002';
const BID = '2310200';
const PUBLIC = '8061000';

interface FakeWindow {
  arguments: { oArgs: { elctrnBidId: string; sMenuId?: string } };
  form: { div_work: { form: Record<string, unknown> } };
  amount: string;
}

const rows = (count: () => number, column: (name: string) => unknown = () => undefined) => ({ getRowCount: count, getColumn: (_row: number, name: string) => column(name) });

/** eaT의 창 규칙을 흉내 낸다. 창은 메뉴마다 하나이고, 셋째 인자가 `true`면 열린 창의 내용이 바뀌며 적어 둔 금액이 사라진다. */
function fakeEat(options: { signedIn?: boolean } = {}) {
  const state = { signedIn: options.signedIn ?? true, frames: 'settled' as 'settled' | 'loading', login: true, system: 'NEAT', menus: [BID, PUBLIC], front: null as string | null, max: 15 };
  const windows: Record<string, FakeWindow> = {};
  const calls: unknown[][] = [];
  const load = (menu: string) => {
    const found = windows[`win${menu}`]!;
    found.form.div_work.form = { ds_info: rows(() => 1, (name) => (name === 'ELCTRN_BID_ID' ? found.arguments.oArgs.elctrnBidId : null)) };
  };
  const mark = () => (state.frames === 'loading' ? undefined : state.signedIn ? 'Y' : 'N');
  const application = {
    get gv_stmId() { return state.system; },
    get gv_maxOpenWin() { return state.max; },
    gds_UserInfo: rows(() => (state.signedIn ? 1 : 0)),
    gds_openWin: rows(() => Object.keys(windows).length),
    gv_fsWork: { frames: windows },
    gv_cfMdi: { form: { get fv_login() { return mark(); } } },
    gv_cfHome: { form: { get visible() { return state.login; } } },
    gv_cfTop: {
      form: {
        get fv_login() { return mark(); },
        gfn_newMdi(menu: string, args: FakeWindow['arguments']['oArgs'], reload: boolean) {
          // 진짜는 첫 줄부터 위 프레임 폼을 `this`로 쓴다. 떼어 내 부르면 여기서도 오류가 난다.
          if (this !== application.gv_cfTop.form) throw new TypeError('위 프레임 폼에서 부르지 않았다');
          calls.push([menu, args, reload]);
          if (!state.menus.includes(menu)) return 'AuthError';
          const existing = windows[`win${menu}`];
          state.front = menu;
          if (existing === undefined) windows[`win${menu}`] = { arguments: { oArgs: args }, form: { div_work: { form: {} } }, amount: '0' };
          else if (reload) Object.assign(existing, { arguments: { oArgs: args }, amount: '0' });
          return undefined;
        },
      },
    },
  };
  let clock = 1_000;
  const opener = createNoticeOpener({ nexacro: { getApplication: () => application } }, () => clock);
  const send = (noticeId: string, orderId = 'a', probe = false): EatTabState => opener.handle({ noticeId, orderId, probe }).state;
  /** 로그인하면 eaT가 프레임을 다시 부르며 열린 창을 모두 지운다. */
  const signIn = () => {
    state.signedIn = true;
    state.frames = 'loading';
    for (const name of Object.keys(windows)) delete windows[name];
  };
  return { state, windows, calls, load, opener, send, signIn, wait: (milliseconds: number) => void (clock += milliseconds) };
}

describe('eaT 안에서 공고 열기', () => {
  test('로그인했으면 내공고 상세를, 로그인하지 않았으면 공개 상세를 eaT 목록과 같은 인자로 연다', () => {
    const inside = fakeEat();
    expect(inside.send(NOTICE)).toBe('opening');
    expect(inside.calls).toEqual([[BID, { elctrnBidId: NOTICE }, false]]);
    const outside = fakeEat({ signedIn: false });
    expect(outside.send(NOTICE)).toBe('opening');
    expect(outside.calls).toEqual([[PUBLIC, { elctrnBidId: NOTICE, sMenuId: '8060100' }, false]]);
  });

  test('같은 주문을 되풀이해 받아도 한 번만 열고, 그 공고가 뜨면 떴다고 답한다', () => {
    const eat = fakeEat();
    expect([eat.send(NOTICE), eat.send(NOTICE)]).toEqual(['opening', 'opening']);
    eat.load(BID);
    expect(eat.send(NOTICE)).toBe('shown');
    expect(eat.calls).toHaveLength(1);
  });

  test('살펴보기는 eaT를 건드리지 않는다', () => {
    const eat = fakeEat();
    expect(eat.send(NOTICE, 'a', true)).toBe('free');
    expect(eat.calls).toEqual([]);
  });

  test('다른 공고가 열려 있으면 부르지 않아 적어 둔 금액이 그대로다', () => {
    const eat = fakeEat();
    eat.send(OTHER, 'first');
    eat.load(BID);
    eat.windows[`win${BID}`]!.amount = '3503135';
    expect(eat.send(NOTICE, 'second')).toBe('occupied');
    expect(eat.calls).toHaveLength(1);
    expect(eat.windows[`win${BID}`]).toMatchObject({ amount: '3503135', arguments: { oArgs: { elctrnBidId: OTHER } } });
  });

  test('같은 공고가 이미 열려 있으면 앞으로 가져오고 적어 둔 금액은 그대로다', () => {
    const eat = fakeEat();
    eat.send(NOTICE, 'first');
    eat.load(BID);
    eat.windows[`win${BID}`]!.amount = '3503135';
    eat.state.front = null;
    eat.send(NOTICE, 'second');
    expect(eat.send(NOTICE, 'second')).toBe('shown');
    expect(eat.state).toMatchObject({ front: BID });
    expect(eat.windows[`win${BID}`]!.amount).toBe('3503135');
  });

  test('연 뒤 사용자가 창을 닫으면 같은 주문으로 다시 열지 않는다', () => {
    const eat = fakeEat();
    eat.send(NOTICE);
    delete eat.windows[`win${BID}`];
    expect(eat.send(NOTICE)).toBe('gone');
    expect(eat.calls).toHaveLength(1);
  });

  test('프레임이 뜨는 중이거나 로그인 확인 전이거나 다른 시스템이면 열지 않는다', () => {
    const loading = fakeEat();
    loading.state.frames = 'loading';
    const checking = fakeEat({ signedIn: false });
    checking.state.login = false;
    const other = fakeEat();
    other.state.system = 'SEAT';
    for (const eat of [loading, checking, other]) {
      expect(eat.send(NOTICE)).toBe('not-ready');
      expect(eat.calls).toEqual([]);
    }
    expect(createNoticeOpener({}).handle({ noticeId: NOTICE, orderId: 'a', probe: false })).toEqual({ state: 'not-ready', signedIn: false });
  });

  test('eaT 메뉴가 늦게 오면 다시 부탁하고, 끝내 없으면 다섯 번에서 그만둔다', () => {
    const late = fakeEat();
    late.state.menus = [];
    expect(late.send(NOTICE)).toBe('not-ready');
    late.state.menus = [BID];
    expect(late.send(NOTICE)).toBe('opening');
    const denied = fakeEat();
    denied.state.menus = [];
    const answers = Array.from({ length: 8 }, () => denied.send(NOTICE));
    expect(answers).toEqual([...Array<EatTabState>(5).fill('not-ready'), 'gone', 'gone', 'gone']);
    expect(denied.calls).toHaveLength(5);
    expect(denied.windows).toEqual({});
  });

  test('창이 꽉 찼으면 eaT 알림을 띄우지 않고 물러난다', () => {
    const eat = fakeEat();
    eat.state.max = 0;
    expect(eat.send(NOTICE)).toBe('occupied');
    expect(eat.calls).toEqual([]);
  });
});

describe('로그인한 뒤 다시 열기', () => {
  test('프레임이 다 뜬 뒤에 방금 누른 공고를 내공고 상세로 한 번만 연다', () => {
    const eat = fakeEat({ signedIn: false });
    eat.send(NOTICE);
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(1);
    eat.signIn();
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(1);
    eat.state.frames = 'settled';
    eat.opener.reopenAfterSignIn();
    expect(eat.calls.slice(1)).toEqual([[BID, { elctrnBidId: NOTICE }, false]]);
    delete eat.windows[`win${BID}`];
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(2);
  });

  test('로그인한 계정에 그 메뉴가 없으면 다시 열기도 다섯 번에서 그만둔다', () => {
    const eat = fakeEat({ signedIn: false });
    eat.send(NOTICE);
    eat.signIn();
    eat.state.frames = 'settled';
    eat.state.menus = [PUBLIC];
    for (let tick = 0; tick < 20; tick += 1) eat.opener.reopenAfterSignIn();
    expect(eat.calls.slice(1)).toHaveLength(5);
  });

  test('로그인하고 연 공고는 다시 열지 않는다', () => {
    const eat = fakeEat();
    eat.send(NOTICE);
    delete eat.windows[`win${BID}`];
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(1);
  });

  test('로그인한 뒤 사용자가 다른 공고를 먼저 열었으면 그 화면을 둔다', () => {
    const eat = fakeEat({ signedIn: false });
    eat.send(NOTICE);
    eat.signIn();
    eat.windows[`win${BID}`] = { arguments: { oArgs: { elctrnBidId: OTHER } }, form: { div_work: { form: {} } }, amount: '3503135' };
    eat.state.frames = 'settled';
    eat.opener.reopenAfterSignIn();
    delete eat.windows[`win${BID}`];
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(1);
  });

  test('10분이 지난 뒤의 로그인에는 열지 않는다', () => {
    const eat = fakeEat({ signedIn: false });
    eat.send(NOTICE);
    eat.signIn();
    eat.state.frames = 'settled';
    eat.wait(10 * 60 * 1000 + 1);
    eat.opener.reopenAfterSignIn();
    expect(eat.calls).toHaveLength(1);
  });
});
