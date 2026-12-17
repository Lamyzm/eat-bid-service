/**
 * @module 책임: 내 계정 준비 순서 세 줄(사업장·이용권·크롬 확장)의 상태 값과 지금 줄을 준비 상태 응답과 사업장 목록에서 고른다(onboarding spec
 * §1.2, PDR-0017 결정 2·3, #1065).
 */
import type { MyReadinessBusiness, MyReadinessPass } from '@/api/account';
import { instantMilliseconds, kstShortDateOf } from '@/shared/lib/instant-clock';

export type ReadinessStep = 'business' | 'pass' | 'extension';

export interface PassRow {
  readonly status: string;
  readonly done: boolean;
  /** 만료일(받는 마지막 KST 날짜)이다. 이용권이 없으면 없다. */
  readonly expiresOn: string | null;
  /** 이용권이 없을 때 그 줄이 말하는 사실이다. 연락 줄과 함께 사장님이 기다리는 동안 무엇이 열리는지 말한다. */
  readonly fact: string | null;
  /**
   * 기간이 있었던 이용권(이용 중·만료)의 연장 길이다. 요금 방식이 정해지기 전에는 사람이 입금을 확인하고 손으로 연장하므로 금액·계좌·청구서
   * 없이 이 말만 둔다(PDR-0016 머리, 10-next-batch §10.5 1번). 처음 받는 이용권은 연장이 아니라 문의가 길이라 없다.
   */
  readonly renewal: string | null;
}

/** 연장 길 한 마디다. 화면 글의 정본은 ui-words 준비 순서 줄이다. */
export const PASS_RENEWAL = '입금 확인 뒤 연장';

export interface ExtensionRow {
  readonly status: string;
  readonly done: boolean;
  /** 사업장별 연결 날짜(`12-15`)다. 아직 연결 전이면 null이다. 사업장 표의 `크롬 확장` 칸이 읽는다. */
  readonly byBusiness: ReadonlyMap<string, string | null>;
}

/**
 * 연결 날짜는 `12-15` 꼴이다. 브라우저에서 `Date`·`Temporal`을 쓰지 않으므로(instant-clock) 오늘을 알 수 없어 연도는 붙이지 않는다 — 연결은
 * 처음 설치하는 며칠 안의 일이라 해가 바뀐 날짜가 섞일 일이 드물다.
 */
export function connectedDayText(instant: string): string {
  return kstShortDateOf(instantMilliseconds(instant));
}

export function passRow(pass: MyReadinessPass): PassRow {
  switch (pass.state) {
    case 'none':
      return {
        status: '이용권 없음',
        done: false,
        expiresOn: null,
        fact: '이용권이 생기면 eaT 화면에 값이 나와요',
        renewal: null
      };
    case 'active':
      return {
        status: pass.endingSoon ? '만료 7일 전' : '이용 중',
        done: true,
        expiresOn: pass.expiresOn,
        fact: null,
        renewal: PASS_RENEWAL
      };
    case 'ended':
      return {
        status: '이용권 만료',
        done: false,
        expiresOn: pass.expiresOn,
        fact: null,
        renewal: PASS_RENEWAL
      };
  }
}

/**
 * 사업장이 둘 이상이면 `N곳 중 M곳 연결`이다(PDR-0017 결정 3). 한 곳이면 연결 날짜를 줄에 바로 쓴다. 사업장별 날짜는 줄 아래가 아니라 사업장
 * 표의 `크롬 확장` 칸이 보인다 — 열 곳이 넘으면 줄 아래 목록이 준비 순서를 밀어내기 때문이다(#1065 시안).
 */
export function extensionRow(businesses: readonly MyReadinessBusiness[]): ExtensionRow {
  const byBusiness = new Map(
    businesses.map((business) => [
      business.businessId,
      business.firstEatObservedAt === null ? null : connectedDayText(business.firstEatObservedAt)
    ])
  );
  const connected = businesses.filter((business) => business.firstEatObservedAt !== null).length;
  const total = businesses.length;
  const done = total > 0 && connected === total;
  if (connected === 0) return { status: '연결 전', done, byBusiness };
  if (total === 1) {
    return { status: `연결됨 ${[...byBusiness.values()][0] ?? ''}`.trim(), done, byBusiness };
  }
  return { status: `${total}곳 중 ${connected}곳 연결`, done, byBusiness };
}

/** 끝나지 않은 첫 줄이다. 모두 끝났으면 null이다. 줄 순서는 고정이고 앞 줄이 끝나지 않아도 뒤 줄의 행동은 열려 있다(spec §1.2). */
export function currentStep(input: {
  readonly businessCount: number;
  readonly passDone: boolean;
  readonly extensionDone: boolean;
}): ReadinessStep | null {
  if (input.businessCount === 0) return 'business';
  if (!input.passDone) return 'pass';
  if (!input.extensionDone) return 'extension';
  return null;
}
