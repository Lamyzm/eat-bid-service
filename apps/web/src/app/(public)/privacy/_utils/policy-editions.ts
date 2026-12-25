/**
 * @module 책임: 개인정보처리방침의 시행일별 문장과 어느 날 어느 방침이 시행 중인지를 소유한다(#1469).
 *
 * 방침은 고치지 않고 더한다. 시행한 방침의 문장을 고치면 그때 무엇을 알렸는지 볼 수 없으므로, 바뀐 문장을 담은 방침을 목록 끝에 더하고
 * 알린 날과 시행일을 적는다. 방침 본문과 변경 전·후 표는 같은 문장을 읽어 둘이 어긋나지 않는다. 모든 방침이 같은 절은
 * `_site`·`_extension`에 있고, 그 절을 바꿀 때 여기로 옮긴다. 문안의 권위는 `docs/product/legal/`이다.
 */
import { Temporal } from '@eatbid/domain';

/** 2절 표의 한 줄이다: 구분, 항목, 수집 방법. */
export type PolicyItemRow = readonly [name: string, items: string, method: string];

export interface PolicyEdition {
  /** 시행일(서울 날짜)이다. 방침의 주소(`/privacy/<시행일>`)이기도 하다. */
  readonly effectiveDate: string;
  /** 화면에 알린 날(서울 날짜)이다. 배포하는 날로 적는다. 처음 낸 방침은 알리는 기간이 없어 비운다. */
  readonly announcedDate: string | null;
  /** 1절 첫 항목이다. 쉼표로 이어 한 문장으로 보이고, 변경 표에는 달라진 목적만 나온다. */
  readonly signupPurposes: readonly string[];
  /** 2절 표에서 회원 가입·로그인 바로 아래에 서는 줄이다. */
  readonly signupItems: readonly PolicyItemRow[];
  readonly previousPolicies: string;
}

/** 시행일 순서다. 새 방침은 끝에 더한다. */
export const POLICY_EDITIONS: readonly [PolicyEdition, ...PolicyEdition[]] = [
  {
    effectiveDate: '2026-12-10',
    announcedDate: null,
    signupPurposes: ['회원 가입과 로그인', '회원 확인', '부정 이용 방지'],
    signupItems: [],
    previousPolicies: '이전 방침은 10절의 개인정보 보호책임자에게 요청하면 보내 드립니다.'
  },
  {
    effectiveDate: '2027-01-02',
    announcedDate: '2026-12-26',
    signupPurposes: [
      '회원 가입과 로그인',
      '회원 확인',
      '이용권 발급 전 가입 정보 확인을 위한 연락',
      '부정 이용 방지'
    ],
    signupItems: [
      ['가입 정보 입력', '이름, 전화번호, 사업자등록번호', '회원이 사이트에 직접 입력'],
      [
        '약관 동의',
        '동의한 이용약관의 시행일, 동의 일시',
        '회원이 가입할 때 약관에 동의하면 자동으로 기록'
      ]
    ],
    previousPolicies: '이전 방침은 아래에서 확인할 수 있습니다.'
  }
];

export function policyEdition(effectiveDate: string): PolicyEdition | undefined {
  return POLICY_EDITIONS.find((edition) => edition.effectiveDate === effectiveDate);
}

/** 그날 시행 중인 방침이다. 첫 시행일보다 이른 날은 없으므로 첫 방침으로 답한다. */
export function policyInEffect(today: Temporal.PlainDate): PolicyEdition {
  return POLICY_EDITIONS.findLast((edition) => hasStarted(edition, today)) ?? POLICY_EDITIONS[0];
}

/** 알렸지만 아직 시행하지 않은 방침이다. 하나가 시행되기 전에 다음 것을 알릴 수 있어 먼저 시행할 것부터 모두 낸다. */
export function upcomingPolicies(
  today: Temporal.PlainDate,
  editions: readonly PolicyEdition[] = POLICY_EDITIONS
): readonly PolicyEdition[] {
  return editions.filter((edition) => !hasStarted(edition, today));
}

function hasStarted(edition: PolicyEdition, today: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(edition.effectiveDate, today) <= 0;
}

/** 최근 것부터다. */
export function earlierPolicies(edition: PolicyEdition): readonly PolicyEdition[] {
  return POLICY_EDITIONS.slice(0, POLICY_EDITIONS.indexOf(edition)).toReversed();
}

/** 다음 방침이 시행되기 전날이다. 마지막 방침은 끝나는 날이 없다. */
export function lastDateOf(edition: PolicyEdition): Temporal.PlainDate | null {
  const next = POLICY_EDITIONS[POLICY_EDITIONS.indexOf(edition) + 1];
  return next === undefined
    ? null
    : Temporal.PlainDate.from(next.effectiveDate).subtract({ days: 1 });
}
