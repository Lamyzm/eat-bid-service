/** @module 책임: 방침의 날짜 글과 변경 전·후 표의 줄을 짓는다. 시행 전에도 뒤에도 맞는 글만 낸다 — 방침 하나의 화면은 날짜를 읽지 않는다. */
import { Temporal } from '@eatbid/domain';

import {
  earlierPolicies,
  lastDateOf,
  type PolicyEdition,
  type PolicyItemRow
} from './policy-editions';

export interface PolicyChange {
  readonly section: string;
  readonly rows: readonly PolicyChangeRow[];
}

export interface PolicyChangeRow {
  readonly label: '변경 전' | '변경 후' | '추가' | '삭제';
  /** 한 절에서 여러 항목이 바뀌면 항목마다 한 문장이다. */
  readonly sentences: readonly string[];
}

interface EditionSection {
  readonly section: string;
  readonly lines: (edition: PolicyEdition) => readonly string[];
}

/** 시행일마다 다른 칸은 모두 여기 있어야 한다. 방침에 칸을 더하고 이 표를 빠뜨리면 손님에게 알리지 못한 채 바뀌므로 자료형이 막는다. */
const EDITION_SECTIONS = {
  signupPurposes: {
    section: '1. 개인정보를 처리하는 목적',
    lines: ({ signupPurposes }) => signupPurposes
  },
  signupItems: {
    section: '2. 처리하는 개인정보 항목과 수집 방법',
    lines: ({ signupItems }) => signupItems.map(itemText)
  },
  extensionSentValues: {
    section: '12. 크롬 확장: eatbid 서버로 보내는 값',
    lines: ({ extensionSentValues }) => extensionSentValues
  },
  extensionOpenInEat: {
    section: '12. 크롬 확장: eaT에서 하는 일',
    lines: ({ extensionOpenInEat }) => extensionOpenInEat
  },
  extensionEatPermission: {
    section: '12. 크롬 확장: 확장이 쓰는 권한',
    lines: ({ extensionEatPermission }) => [extensionEatPermission]
  },
  previousPolicies: {
    section: '13. 방침 변경',
    lines: ({ previousPolicies }) => [previousPolicies]
  }
} satisfies Record<Exclude<keyof PolicyEdition, 'effectiveDate' | 'announcedDate'>, EditionSection>;

export function policyDateText(date: Temporal.PlainDate | string): string {
  const { year, month, day } = Temporal.PlainDate.from(date);
  return `${year}년 ${month}월 ${day}일`;
}

/** 시행 중이거나 곧 시행할 방침의 날짜 줄이다. */
export function policyStartText({ announcedDate, effectiveDate }: PolicyEdition): string {
  const start = `시행일 ${policyDateText(effectiveDate)}`;
  return announcedDate === null ? start : `공고일 ${policyDateText(announcedDate)}, ${start}`;
}

/** 방침 하나를 따로 연 화면의 제목이다. 여러 방침을 탭으로 띄워도 이름으로 구분된다. */
export function policyTitle({ effectiveDate }: PolicyEdition): string {
  return `개인정보처리방침(${policyDateText(effectiveDate)} 시행)`;
}

/** 방침 하나를 따로 연 화면의 날짜 줄이다. 끝나는 날이 정해졌으면 적용 기간을 보인다. */
export function policyTermText(edition: PolicyEdition): string {
  const last = lastDateOf(edition);
  return last === null
    ? policyStartText(edition)
    : `${policyDateText(edition.effectiveDate)} ~ ${policyDateText(last)} 적용`;
}

/** 바로 앞 방침과 견준 줄이다. 처음 낸 방침은 견줄 것이 없어 비어 있다. */
export function policyChanges(edition: PolicyEdition): readonly PolicyChange[] {
  const [before] = earlierPolicies(edition);
  return before === undefined ? [] : changesBetween(before, edition);
}

/** 두 방침에서 서로 다른 문장만 절 순서로 낸다. 더한 문장, 고친 문장, 지운 문장이 모두 나온다. */
export function changesBetween(
  before: PolicyEdition,
  after: PolicyEdition
): readonly PolicyChange[] {
  return Object.values(EDITION_SECTIONS).flatMap(({ section, lines }) => {
    const [was, is] = [lines(before), lines(after)];
    const gone = was.filter((line) => !is.includes(line));
    const fresh = is.filter((line) => !was.includes(line));
    const rows = changeRows(gone, fresh);
    return rows.length === 0 ? [] : [{ section, rows }];
  });
}

/** 그 절에서 한쪽 방침에만 문장이 있으면 견줄 짝이 없다. 빈 `변경 전`을 세우지 않고 추가인지 삭제인지로 적는다. */
function changeRows(gone: readonly string[], fresh: readonly string[]): readonly PolicyChangeRow[] {
  if (gone.length === 0 && fresh.length === 0) return [];
  if (gone.length === 0) return [{ label: '추가', sentences: fresh }];
  if (fresh.length === 0) return [{ label: '삭제', sentences: gone }];
  return [
    { label: '변경 전', sentences: gone },
    { label: '변경 후', sentences: fresh }
  ];
}

function itemText([name, items, method]: PolicyItemRow): string {
  return `${name}: ${items} (${method})`;
}
