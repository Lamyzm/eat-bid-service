/**
 * @module 책임: 사용자가 사이트에서 `eaT에서 열기`를 눌렀을 때 그 공고의 상세 화면을 eaT 안에서 여는 일을 소유한다(ADR 0143). 이 파일은 eaT
 * 페이지 쪽(MAIN world)에서 돌고, 확장이 eaT의 창을 다루는 곳은 이 파일 하나다. 열지 말지의 규칙은 judge/open-notice가 정한다.
 * 단추·입력칸·동의·저장 주소에는 손대지 않는다.
 */
/**
 * 여는 길은 eaT가 자기 목록에서 상세를 열 때 쓰는 `gfn_newMdi(메뉴, 인자, 다시 부를지)` 하나다. 공개 화면 코드(2026-12-25 받은
 * `Frame.js`·`MDIFrame`)에서 확인한 동작은 이렇다.
 * - 창 이름은 `win` + 메뉴 번호라 메뉴 하나에 창이 하나다. 그 창이 없으면 탭이 하나 늘고 다른 화면은 그대로다.
 * - 그 창이 있고 셋째 인자가 `true`면 창의 내용이 새 공고로 바뀌어 적어 둔 금액이 사라진다. `false`면 앞으로 가져오기만 한다.
 *   그래서 이 파일은 **언제나 `false`로 부른다.** 창이 없을 때 여는 동작은 셋째 인자와 상관없다.
 * - 상세 화면은 뜰 때 스스로 `DO_EFT_YN=N`(조회)으로 부른다. 투찰 시도 기록이 생기지 않는다.
 */
import { deskStep, probeState, type EatDesk, type EatTabReply, type OpenNoticeOrder } from '../judge/open-notice';
import { firstRow, isOff, property, text, type NexacroHost } from './read-nexacro';

/** 내공고현황에서 연 공고 상세(EPTM300M02)다. 입찰금액 칸이 있는 화면이고 로그인해야 메뉴에 있다. */
const BID_DETAIL_MENU = '2310200';
/** 로그인하지 않은 사람에게 보이는 공고 상세(EPTM600M02)다. 인자의 `sMenuId`는 eaT 공개 목록이 넘기는 값이다. */
const PUBLIC_DETAIL_MENU = '8061000';
const PUBLIC_LIST_MENU = '8060100';
/** 이 확장이 다루는 eaT 시스템이다. 같은 주소의 급식 시스템(SeaT) 화면에서는 열지 않는다. */
const NEAT_SYSTEM = 'NEAT';
const DEFAULT_MAX_WINDOWS = 15;
/** 로그인 뒤 다시 열어 주는 기한이다. 공동인증서 로그인에 걸리는 시간보다 넉넉하고, 한참 뒤의 로그인에 옛 공고가 뜨지 않을 만큼 짧다. */
const REOPEN_WITHIN_MS = 10 * 60 * 1000;

/** 준비된 eaT가 그 메뉴를 거절할 때 다시 부탁하는 횟수다. 메뉴 목록이 늦게 오는 때를 덮고, 메뉴 권한이 없는 계정에서는 그만둔다. */
const MAX_REFUSALS = 5;

function rowCount(dataset: unknown): number {
  const count = property(dataset, 'getRowCount');
  return typeof count === 'function' ? Number(count.call(dataset)) : 0;
}

/**
 * 공고를 열 자리의 사정을 읽는다.
 *
 * eaT는 위 프레임과 탭 프레임이 뜬 뒤에야 창을 열 수 있고, 로그인하면 두 프레임을 다시 불러 열린 창을 모두 지운다. 그래서 두 프레임의
 * 로그인 표시가 지금 로그인 상태와 같아진 뒤를 준비로 본다. 로그인 전에는 로그인 화면이 보이는 것도 함께 본다 — eaT는 이어진 세션이 없다고
 * 확인한 다음에야 그 화면을 보인다(2026-12-25 공개 화면 실측: 두 프레임이 뜨고 약 0.5초 뒤). 그 전에 공개 상세를 열면 곧 로그인되며 지워진다.
 */
function readDesk(application: unknown): EatDesk {
  const signedIn = rowCount(property(application, 'gds_UserInfo')) > 0;
  const mark = signedIn ? 'Y' : 'N';
  const topForm = property(property(application, 'gv_cfTop'), 'form');
  const tabForm = property(property(application, 'gv_cfMdi'), 'form');
  const homeForm = property(property(application, 'gv_cfHome'), 'form');
  const loginSettled = signedIn || (property(homeForm, 'visible') !== undefined && !isOff(property(homeForm, 'visible')));
  const frame = property(property(property(application, 'gv_fsWork'), 'frames'), `win${signedIn ? BID_DETAIL_MENU : PUBLIC_DETAIL_MENU}`);
  const screen = property(property(property(frame, 'form'), 'div_work'), 'form');
  const max = Number(text(property(application, 'gv_maxOpenWin')) ?? DEFAULT_MAX_WINDOWS);
  return {
    ready: property(application, 'gv_stmId') === NEAT_SYSTEM
      && typeof property(topForm, 'gfn_newMdi') === 'function'
      && property(topForm, 'fv_login') === mark
      && property(tabForm, 'fv_login') === mark
      && loginSettled,
    signedIn,
    windowOpen: typeof frame === 'object' && frame !== null,
    requestedId: text(property(property(property(frame, 'arguments'), 'oArgs'), 'elctrnBidId')),
    shownId: firstRow(property(screen, 'ds_info'), 'ELCTRN_BID_ID'),
    roomLeft: rowCount(property(application, 'gds_openWin')) < (Number.isFinite(max) ? max : DEFAULT_MAX_WINDOWS),
  };
}

/** eaT에 상세 화면을 부탁한다. 거짓이면 그 메뉴가 없어 아무 일도 일어나지 않은 것이다. */
function callEat(application: unknown, noticeId: string, signedIn: boolean): boolean {
  const topForm = property(property(application, 'gv_cfTop'), 'form');
  const open = property(topForm, 'gfn_newMdi');
  if (typeof open !== 'function') return false;
  const answer: unknown = signedIn
    ? open.call(topForm, BID_DETAIL_MENU, { elctrnBidId: noticeId }, false)
    : open.call(topForm, PUBLIC_DETAIL_MENU, { elctrnBidId: noticeId, sMenuId: PUBLIC_LIST_MENU }, false);
  return answer !== 'AuthError';
}

/** 마지막으로 연 주문이다. 로그인 앞뒤로 창이 달라 따로 적는다. 페이지 메모리에만 있어 탭을 닫거나 다시 불러오면 사라진다. */
interface LastOrder {
  readonly noticeId: string;
  readonly orderId: string;
  readonly at: number;
  readonly openedSignedOut: boolean;
  readonly openedSignedIn: boolean;
}

export interface NoticeOpener {
  /** 주문 하나에 답한다. 같은 주문을 여러 번 받아도 여는 것은 로그인 앞뒤로 한 번씩이다. */
  handle(order: OpenNoticeOrder): EatTabReply;
  /** 로그인 전에 연 공고가 있고 이제 로그인했으면 그 공고를 한 번 연다. 다리가 때마다 부른다. */
  reopenAfterSignIn(): void;
}

export function createNoticeOpener(host: NexacroHost, now: () => number = () => performance.now()): NoticeOpener {
  let last: LastOrder | null = null;
  let refused = { orderId: '', signedIn: false, count: 0 };

  const openOnce = (application: unknown, desk: EatDesk, noticeId: string, orderId: string): boolean => {
    const before = last;
    const same = before?.orderId === orderId ? before : null;
    // 부르기 전에 적는다. eaT가 도중에 오류를 던져도 같은 주문으로 두 번 열지 않는다.
    last = {
      noticeId,
      orderId,
      at: same?.at ?? now(),
      openedSignedOut: (same?.openedSignedOut ?? false) || !desk.signedIn,
      openedSignedIn: (same?.openedSignedIn ?? false) || desk.signedIn,
    };
    if (callEat(application, noticeId, desk.signedIn)) return true;
    const again = refused.orderId === orderId && refused.signedIn === desk.signedIn;
    refused = { orderId, signedIn: desk.signedIn, count: again ? refused.count + 1 : 1 };
    // 상한에 닿으면 연 것으로 적어 둔 채 둔다. 창이 없으니 다음 답은 `gone`이고, 로그인 뒤 다시 열기도 멈춘다.
    if (refused.count < MAX_REFUSALS) last = before;
    return false;
  };

  return {
    handle(order) {
      let signedIn = false;
      try {
        const application = host.nexacro?.getApplication?.();
        const desk = readDesk(application);
        signedIn = desk.signedIn;
        if (order.probe) return { state: probeState(desk, order.noticeId), signedIn };
        const acted = last?.orderId === order.orderId && (signedIn ? last.openedSignedIn : last.openedSignedOut);
        const step = deskStep(desk, order.noticeId, acted);
        if (step !== 'open' && step !== 'bring') return { state: step, signedIn };
        return { state: openOnce(application, desk, order.noticeId, order.orderId) ? 'opening' : 'not-ready', signedIn };
      } catch {
        return { state: 'not-ready', signedIn };
      }
    },
    reopenAfterSignIn() {
      if (last === null || last.openedSignedIn) return;
      if (now() - last.at > REOPEN_WITHIN_MS) {
        last = null;
        return;
      }
      try {
        const application = host.nexacro?.getApplication?.();
        const desk = readDesk(application);
        if (!desk.ready || !desk.signedIn) return;
        const step = deskStep(desk, last.noticeId, false);
        if (step === 'open' || step === 'bring') openOnce(application, desk, last.noticeId, last.orderId);
        // 사용자가 그새 다른 공고를 열었으면 그 화면을 두고 다시 열기를 접는다.
        else last = null;
      } catch {
        last = null;
      }
    },
  };
}
