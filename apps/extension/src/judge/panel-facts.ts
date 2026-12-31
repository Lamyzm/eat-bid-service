/**
 * @module 책임: 사이드 패널이 모은 사실의 모양과, 다음에 Server에 물을 것 하나를 고르는 순서를 소유한다.
 *
 * 순서가 곧 규칙이다: 서버가 이 확장 버전을 받는지 → eaT 화면인지 → eatbid 로그인 → eaT 로그인 → 등록 맞추기 → 공고번호 → 값 → 이용권 기간 → 공고 기록.
 * 공고를 열지 않아 값을 물을 수 없는 화면에서는 오늘 넣을 공고를 묻는다.
 * 앞 단계가 막히면 뒤 단계의 요청을 보내지 않는다 — 로그아웃 상태나 등록 안 된 업체로 값 요청이 나가지 않는다는 인수 기준이 이 순서에서 나온다.
 */
import type { MyPanelNoticeV1Response, PanelRecentYearWire } from '@eatbid/contracts/api/v1/me';
import type { Temporal } from '@eatbid/domain';

import type { FillAttempt } from './amount-fill';
import type { EatPageReading } from './eat-page';
import type { BidValueFact, BusinessMatch, CompatibilityFact, PanelNoticeFact, PanelTodayFact, PassFact, SessionFact } from './server-facts';

/**
 * 업데이트 단추를 누르기 전(`idle`), 스토어에서 받는 중(`fetching`), 스토어에 아직 새 버전이 없음(`not-yet`), 확인하지 못함(`failed`:
 * 크롬이 너무 잦은 확인을 막았거나 오류, 또는 받는 중이 마감을 넘김)이다. 둘을 가르는 까닭은 실패를 "새 버전이 없다"로 말하면 사실이
 * 아니어서다.
 */
export type UpdateProgress = 'idle' | 'fetching' | 'not-yet' | 'failed';

/**
 * 크롬 `requestUpdateCheck`의 답을 진행으로 바꾼다. `update_available`이면 받는 중이고 다 받으면 background가 다시 띄운다.
 * `no_update`만 스토어에 새 버전이 없다는 답이다. `throttled`·오류는 확인하지 못한 것이다. 어느 쪽이든 사용자가 할 일은 잠시 뒤 다시
 * 누르는 것 하나다.
 */
export function updateProgressOf(status: unknown): UpdateProgress {
  if (status === 'update_available') return 'fetching';
  return status === 'no_update' ? 'not-yet' : 'failed';
}

/** 패널이 모은 사실이다. 아직 묻지 않았거나 앞 단계에서 멈춰 묻지 않을 것은 undefined다. */
export interface PanelFacts {
  /** 패널이 모으기를 시작할 때 먼저 묻는다. 아직 묻지 않았으면 막지 않는다. */
  readonly compatibility?: CompatibilityFact;
  readonly reading: EatPageReading | null;
  readonly session: SessionFact | undefined;
  readonly match?: BusinessMatch;
  readonly value?: BidValueFact;
  /** 사용자가 마지막으로 누른 금액 넣기다. 다른 공고로 옮기면 패널이 지운다. */
  readonly fillAttempt?: FillAttempt;
  readonly copyAttempt?: CopyAttempt;
  /** 업데이트 단추를 누른 뒤의 진행이다. 누르지 않았으면 없다. */
  readonly update?: UpdateProgress;
  /** 계정 이용권의 기간이다. 값을 받은 뒤 이용권 글이 필요할 때만 묻는다. */
  readonly pass?: PassFact;
  /** 지난 낙찰, 넣은 사업장과 개찰 결과다. 값을 그린 뒤에 물으므로 값이 보이는 동안 비어 있을 수 있다. */
  readonly record?: PanelNoticeFact;
  /** 이 사업장으로 앞서 받은 최근 1년이다. 공고와 상관없는 숫자라 공고를 옮길 때마다 다시 묻지 않는다. */
  readonly recentYear?: PanelRecentYearWire;
  /** 계정의 오늘 넣을 공고다. 공고를 열지 않은 화면에서만 묻는다. */
  readonly today?: PanelTodayFact;
  /** 불러오는 중이 상태 사전의 마감(`LOADING_GIVES_UP_AFTER`)을 넘겼다. 계속 도는 표지가 실패를 숨기지 않게 실패로 그린다. */
  readonly stalled?: boolean;
  /** 지금 한국 시각이다. 만료일 표기와 마감까지 남은 시간에 쓴다. */
  readonly now: Temporal.ZonedDateTime;
}

/** 사용자가 마지막으로 누른 복사 하나다. 실패하면 클립보드에 옛 값이 남아 있어 그대로 붙여 넣을 수 있으므로 성공과 갈라 보인다. */
export interface CopyAttempt {
  readonly text: string;
  readonly outcome: 'done' | 'failed';
}

/** 다음에 Server에 물을 것이다. 순서 규칙을 패널 코드가 다시 쓰지 않게 판단이 정한다. */
export type NextRequest =
  | { readonly kind: 'session' }
  | { readonly kind: 'businesses'; readonly businessNumber: string }
  | { readonly kind: 'bid-value'; readonly businessId: string; readonly bidNo: string }
  | { readonly kind: 'pass' }
  | { readonly kind: 'panel-notice'; readonly businessId: string; readonly bidNo: string; readonly recentYear: boolean }
  | { readonly kind: 'panel-today' }
  | { readonly kind: 'none' };

export function nextRequest(facts: PanelFacts): NextRequest {
  if (facts.compatibility?.kind === 'update-required') return { kind: 'none' };
  if (facts.session === undefined) return { kind: 'session' };
  if (facts.session.kind !== 'signed-in') return { kind: 'none' };
  const firm = facts.reading?.firm ?? null;
  const bidNo = facts.reading?.bidNo ?? null;
  const today: NextRequest = facts.today === undefined ? { kind: 'panel-today' } : { kind: 'none' };
  if (firm === null) return today;
  // 상세인데 번호가 없으면 eaT가 그 데이터를 아직 받는 중이다. 곧 값을 물을 화면이라 목록을 묻지 않는다.
  if (firm.businessNumber === null) return bidNo === null ? today : { kind: 'none' };
  if (facts.match === undefined) return { kind: 'businesses', businessNumber: firm.businessNumber };
  if (facts.match.kind === 'unregistered') return today;
  if (facts.match.kind !== 'matched') return { kind: 'none' };
  if (bidNo === null) return today;
  if (facts.value === undefined) return { kind: 'bid-value', businessId: facts.match.businessId, bidNo };
  if (facts.pass === undefined && needsPass(facts)) return { kind: 'pass' };
  // 이용권이 없어도 지난 낙찰과 최근 1년은 보이므로(PDR-0047 결정 6) 값 응답을 받은 공고면 늘 묻는다.
  if (facts.record === undefined && facts.value.kind === 'answered') {
    return { kind: 'panel-notice', businessId: facts.match.businessId, bidNo, recentYear: facts.recentYear === undefined };
  }
  return { kind: 'none' };
}

/** 이용권 기간은 이용권 없음을 둘로 가르거나 값 옆 만료 칩을 붙일 때만 쓴다. 다른 까닭이면 묻지 않는다. */
function needsPass({ value, record }: PanelFacts): boolean {
  if (record?.kind === 'answered' && recordLacksPass(record.response)) return true;
  if (value?.kind !== 'answered') return false;
  if (value.response.state === 'business-not-enabled') return true;
  if (value.response.state !== 'valued') return false;
  return value.response.value.state === 'no-pass' || value.response.value.state === 'value';
}

/** 공고 기록이 이용권이 없다고 했는지다. `no-pass`는 이용권 없이는 기록도 주지 않던 옛 서버의 답이다. */
export function recordLacksPass(response: MyPanelNoticeV1Response): boolean {
  return response.state === 'no-pass' || ('pass' in response && response.pass === 'none');
}
