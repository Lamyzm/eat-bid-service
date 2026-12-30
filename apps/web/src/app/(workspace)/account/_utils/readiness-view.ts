/**
 * @module 책임: 준비 상태 응답에서 사업장별 크롬 확장 연결과 준비 단계(사업장 → 이용권 → 크롬 확장)의 끝남·지금 단계를 고른다(onboarding spec §1.2,
 * PDR-0017 결정 2·3, #1065·#1250).
 */
import type { MyReadinessBusiness, MyReadinessPass } from '@/api/account';
import { isEveryBusinessConnected } from '@/entities/extension-support/utils/extension-connected';
import { instantMilliseconds, kstShortDateOf } from '@/shared/lib/instant-clock';

/** 사업장별 연결 날짜(`12-15`)다. 아직 연결 전이면 null이다. */
export type ConnectionDays = ReadonlyMap<string, string | null>;

/**
 * 연결 날짜는 `12-15` 꼴이다. 브라우저에서 `Date`·`Temporal`을 쓰지 않으므로(instant-clock) 오늘을 알 수 없어 연도는 붙이지 않는다 — 연결은
 * 처음 설치하는 며칠 안의 일이라 해가 바뀐 날짜가 섞일 일이 드물다.
 */
function connectedDayText(instant: string): string {
  return kstShortDateOf(instantMilliseconds(instant));
}

export function connectionDays(businesses: readonly MyReadinessBusiness[]): ConnectionDays {
  return new Map(
    businesses.map(({ businessId, firstEatObservedAt }) => [
      businessId,
      firstEatObservedAt === null ? null : connectedDayText(firstEatObservedAt)
    ])
  );
}

/** 사업장 표의 `크롬 확장` 칸 글이다. 준비 상태를 못 읽었으면(undefined) 모르는 값의 표시다. */
export function connectionText(day: string | null | undefined): string {
  if (day === undefined) return '–';
  return day === null ? '연결 전' : `연결됨 ${day}`;
}

export interface SetupStep {
  /** 누르면 펼칠 칸이다. 칸의 `id`와 같다. */
  readonly tileId: 'biz' | 'pass' | 'ext';
  readonly label: string;
  readonly state: 'done' | 'current' | 'later';
}

/** 단계의 차례는 고정이고 끝나지 않은 첫 단계가 지금 단계다. 모두 끝났으면 빈 목록이라 머리에 아무것도 서지 않는다. */
export function setupSteps({
  businessCount,
  pass,
  connections
}: {
  readonly businessCount: number;
  readonly pass: MyReadinessPass;
  readonly connections: readonly MyReadinessBusiness[];
}): readonly SetupStep[] {
  const steps = [
    { tileId: 'biz', label: '사업장', done: businessCount > 0 },
    { tileId: 'pass', label: '이용권', done: pass.state === 'active' },
    { tileId: 'ext', label: '크롬 확장', done: isEveryBusinessConnected(connections) }
  ] as const;
  const current = steps.find((step) => !step.done);
  if (current === undefined) return [];
  return steps.map((step) => ({
    tileId: step.tileId,
    label: step.label,
    state: step.done ? 'done' : step === current ? 'current' : 'later'
  }));
}
