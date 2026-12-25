/**
 * @module 책임: 사이트의 `eaT에서 열기`를 받아 eaT 탭에서 그 공고를 여는 일(ADR 0143)의 규칙을 소유한다. 어느 탭을 쓸지, 그 탭에서 무엇을
 * 할지, 열어 둔 공고 화면을 언제 건드리지 않는지를 여기 한 곳에서 정하고, background와 eaT 탭이 주고받는 주문의 모양도 함께 둔다.
 *
 * 가장 앞선 규칙은 **열어 둔 공고 화면을 바꾸지 않는다**이다. eaT는 메뉴 하나에 창을 하나만 두어, 같은 메뉴로 다른 공고를 열면 그 창의
 * 내용이 바뀌고 적어 둔 금액이 사라진다. 그래서 그 창에 다른 공고가 있으면 그 탭은 쓰지 않고 새 탭에서 연다.
 */

/** background가 eaT 탭에 보내는 주문이다. */
export const OPEN_EAT_NOTICE = 'eatbid:open-eat-notice';

/**
 * 같은 주문을 여러 번 보내도 공고는 한 번만 연다. background는 열렸는지 알려고 같은 주문을 되풀이해 보낸다.
 * - `orderId`: 사이트에서 한 번 누른 일의 이름이다.
 * - `probe`: 참이면 eaT를 건드리지 않고 그 탭의 사정만 답한다. 탭을 고를 때 쓴다.
 */
export interface OpenNoticeOrder {
  readonly noticeId: string;
  readonly orderId: string;
  readonly probe: boolean;
}

/**
 * eaT 탭의 답이다.
 * - `not-ready`: eaT가 아직 뜨는 중이거나 이 화면에서는 열 수 없다.
 * - `free`: 지금 열 수 있다(살펴보기에만 나온다).
 * - `occupied`: 그 자리에 다른 공고가 열려 있거나 eaT 창이 꽉 찼다. 건드리지 않았다.
 * - `opening`: 열었고 eaT가 내용을 불러오는 중이다.
 * - `shown`: 그 공고가 화면에 떴다.
 * - `gone`: 열었는데 그 공고가 그 자리에 없다. 사용자가 닫았거나 다른 공고를 열었거나 eaT가 열지 않았다. 다시 열지 않는다.
 */
export type EatTabState = 'not-ready' | 'free' | 'occupied' | 'opening' | 'shown' | 'gone';

export interface EatTabReply {
  readonly state: EatTabState;
  readonly signedIn: boolean;
}

const TAB_STATES: readonly string[] = ['not-ready', 'free', 'occupied', 'opening', 'shown', 'gone'] satisfies readonly EatTabState[];
/** 공고 id는 숫자뿐이다. 계약(`eatNoticeIdSchema`)과 같은 꼴을 eaT 페이지 안에서 한 번 더 본다. */
const NOTICE_ID = /^[1-9][0-9]{0,11}$/u;

function record(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** 다른 실행 맥락에서 건너온 주문을 읽는다. 어긋나면 받지 않는다. */
export function openNoticeOrderOf(value: unknown): OpenNoticeOrder | null {
  const order = record(value);
  if (order === null || typeof order.noticeId !== 'string' || !NOTICE_ID.test(order.noticeId)) return null;
  if (typeof order.orderId !== 'string' || order.orderId === '' || typeof order.probe !== 'boolean') return null;
  return { noticeId: order.noticeId, orderId: order.orderId, probe: order.probe };
}

export function eatTabReplyOf(value: unknown): EatTabReply | null {
  const reply = record(value);
  if (reply === null || typeof reply.state !== 'string' || !TAB_STATES.includes(reply.state) || typeof reply.signedIn !== 'boolean') return null;
  return { state: reply.state as EatTabState, signedIn: reply.signedIn };
}

/** eaT 페이지에서 꺼낸, 공고를 열 자리의 사정이다. */
export interface EatDesk {
  readonly ready: boolean;
  readonly signedIn: boolean;
  /** 공고 상세 메뉴의 창이 열려 있는지다. */
  readonly windowOpen: boolean;
  /** 그 창에 부탁한 공고 id다. 못 읽으면 null이다. */
  readonly requestedId: string | null;
  /** 그 창이 불러온 공고 id다. 아직 불러오는 중이면 null이다. */
  readonly shownId: string | null;
  /** eaT 창을 하나 더 열 수 있는지다. */
  readonly roomLeft: boolean;
}

/**
 * 이 탭에서 할 일이다. `bring`은 이미 열린 그 공고의 창을 앞으로 가져오기만 하고, `open`은 새 창으로 연다. 둘 다 같은 주문에서 한 번만 한다.
 */
export type DeskStep = 'open' | 'bring' | Exclude<EatTabState, 'free'>;

export function deskStep(desk: EatDesk, noticeId: string, acted: boolean): DeskStep {
  if (!desk.ready) return 'not-ready';
  if (desk.windowOpen) {
    // 우리가 연 뒤에 다른 공고가 떴으면 사용자가 옮겨 간 것이다. 새 탭으로 따라가 열면 보고 있던 화면을 빼앗는다.
    if ((desk.shownId ?? desk.requestedId) !== noticeId) return acted ? 'gone' : 'occupied';
    if (!acted) return 'bring';
    return desk.shownId === noticeId ? 'shown' : 'opening';
  }
  if (acted) return 'gone';
  return desk.roomLeft ? 'open' : 'occupied';
}

/** 살펴볼 때의 답이다. eaT를 건드리지 않은 채 지금 열 수 있는지만 말한다. */
export function probeState(desk: EatDesk, noticeId: string): EatTabState {
  const step = deskStep(desk, noticeId, false);
  if (step === 'open') return 'free';
  return step === 'bring' ? 'shown' : step;
}

export interface EatTabCandidate {
  readonly tabId: number;
  readonly reply: EatTabReply;
}

/**
 * 지금 있는 eaT 탭 가운데 쓸 것을 고른다. null이면 새 탭을 연다.
 *
 * 로그인한 탭이 하나라도 있으면 로그인하지 않은 탭은 쓰지 않는다. 로그인 전 화면에는 입찰금액 칸이 없어, 그 탭에서 열면 사용자가 로그인을
 * 다시 해야 한다. 같은 공고가 열린 탭이 먼저이고, 그다음이 빈 탭이다.
 */
export function pickEatTab(candidates: readonly EatTabCandidate[]): number | null {
  const signedIn = candidates.filter(({ reply }) => reply.signedIn && reply.state !== 'not-ready');
  const usable = signedIn.length > 0 ? signedIn : candidates;
  const found = usable.find(({ reply }) => reply.state === 'shown') ?? usable.find(({ reply }) => reply.state === 'free');
  return found?.tabId ?? null;
}
