/**
 * @module 책임: 개인정보처리방침의 시행일별 문장과 어느 날 어느 방침이 시행 중인지를 소유한다(#1469).
 *
 * 방침은 고치지 않고 더한다. 시행한 방침의 문장을 고치면 그때 무엇을 알렸는지 볼 수 없으므로, 바뀐 문장을 담은 방침을 목록 끝에 더하고
 * 알리는 날을 적는다. 시행일은 `announcedOn`이 정한다. 방침 본문과 변경 전·후 표는 같은 문장을 읽어 둘이 어긋나지 않는다. 모든 방침이 같은 절은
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
  /** 12절 `eatbid 서버로 보내는 값`의 끝에 서는 항목이다. */
  readonly extensionSentValues: readonly string[];
  /** 12절 `eaT에서 하는 일`의 둘째 문단부터다. 사이트의 `eaT에서 열기` 때문에 확장이 하는 일을 적는다. */
  readonly extensionOpenInEat: readonly string[];
  /** 12절 `확장이 쓰는 권한`의 ns.eat.co.kr 줄이다. */
  readonly extensionEatPermission: string;
  readonly previousPolicies: string;
}

/** 13절이 약속한, 시행 전에 알리는 기간이다. 회원 권리에 중요한 변경은 30일이라 그때는 이 값을 쓰지 않고 날짜 둘을 따로 적는다. */
const NOTICE_DAYS = 7;

/** 알리는 날 하나로 시행일까지 정한다. 둘을 따로 적으면 배포가 밀렸을 때 한쪽만 고쳐 알리는 기간이 짧아진다. */
function announcedOn(announcedDate: string) {
  const effectiveDate = Temporal.PlainDate.from(announcedDate).add({ days: NOTICE_DAYS });
  return { announcedDate, effectiveDate: effectiveDate.toString() };
}

/** 시행일 순서다. 새 방침은 끝에 더한다. */
export const POLICY_EDITIONS: readonly [PolicyEdition, ...PolicyEdition[]] = [
  {
    effectiveDate: '2026-12-10',
    announcedDate: null,
    signupPurposes: ['회원 가입과 로그인', '회원 확인', '부정 이용 방지'],
    signupItems: [],
    extensionSentValues: [],
    extensionOpenInEat: [],
    extensionEatPermission:
      'ns.eat.co.kr 화면 읽기: eaT 공고 화면에서 위의 값을 읽고, 누를 때 입찰금액 칸에 넣습니다.',
    previousPolicies: '이전 방침은 10절의 개인정보 보호책임자에게 요청하면 보내 드립니다.'
  },
  {
    // 병합하는 날(배포하는 날)로 맞춘다. 시행일은 여기서 나온다.
    ...announcedOn('2026-12-26'),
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
    extensionSentValues: ['확장 버전. 계속 쓸 수 있는 버전인지 확인할 때 보냅니다.'],
    extensionOpenInEat: [
      '사용자가 eatbid.net에서 공고의 ‘eaT에서 열기’ 버튼을 누르면 확장이 eaT 탭에서 그 공고 화면을 엽니다. 이때 eatbid.net은 확장에 그 공고의 eaT 식별 번호 하나만 보냅니다. 확장은 공고 화면을 열었는지, 열지 못했으면 그 까닭만 eatbid.net에 알려 줍니다.',
      '로그인하지 않고 연 공고 화면은 eaT에 로그인하면 닫힙니다. 버튼을 누른 뒤 10분 안에 로그인하면 확장이 그 화면을 다시 엽니다.',
      'eatbid.net은 이 버튼이 있는 화면에서 확장이 설치되어 있는지 확인합니다. 이때 확장은 확장 버전과 ‘eaT에서 열기’ 지원 여부만 알려 줍니다. eatbid.net 화면은 확장에서 받은 정보를 eatbid 서버로 보내지 않습니다.'
    ],
    extensionEatPermission:
      'ns.eat.co.kr 접근: ‘확장이 eaT 화면에서 읽는 값’에 적은 항목을 읽습니다. 사용자가 사이드 패널의 ‘금액 칸에 넣기’를 누를 때만 입찰금액 칸에 금액을 넣고, ‘eaT에서 열기’를 눌렀을 때만 공고 화면을 엽니다.',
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
