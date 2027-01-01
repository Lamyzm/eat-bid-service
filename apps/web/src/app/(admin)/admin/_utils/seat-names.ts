/**
 * @module 책임: 자리 화면과 고객 화면이 같은 말로 쓰는 자리 지역의 이름(`경남 김해시`)과 자리에 든 고객의 이름을 만든다(#1600). 이름은 표시용이고
 * 견줄 때는 code value id와 고객 번호를 쓴다(AGENTS 2).
 */
import type { OperatorCustomerName } from '@/api/operator';

interface NamedArea {
  readonly code: string;
  readonly label: string | null;
}

/** eaT 이름은 `경남/김해시`이고 일부는 `서울 / 서대문구`처럼 빈칸이 있다. 이름을 아직 못 본 코드는 코드 글자로 부른다. */
export function seatAreaParts(area: NamedArea): {
  readonly sido: string | null;
  readonly name: string;
} {
  const label = area.label ?? area.code;
  const slash = label.indexOf('/');
  if (slash < 0) return { sido: null, name: label.trim() };
  return { sido: label.slice(0, slash).trim(), name: label.slice(slash + 1).trim() };
}

/** 시도 `전체` 코드가 말하는 시도 이름이다. 자리 표의 줄, 시도 단추, 찾는 칸에 미리 적는 글이 모두 이 이름을 쓴다. */
export function seatSidoName(sido: NamedArea): string {
  const parts = seatAreaParts(sido);
  return parts.sido ?? parts.name;
}

/** 문장과 창 제목에서 부르는 이름이다: `경남 김해시`, `부산 전체`. */
export function seatAreaText(area: NamedArea): string {
  const { sido, name } = seatAreaParts(area);
  return sido === null ? name : `${sido} ${name}`;
}

/** 칸에 적는 고객 이름이다. 다른 사업장 수(`외 2`)는 붙이지 않는다. 같은 칸에서 고객 수를 말하는 `외 2명`과 헷갈린다. */
export function seatCustomerName(name: OperatorCustomerName): string {
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.label;
    case 'unnamed':
      return '이름 없음';
  }
}

/** 문장 속에서 고객을 부르는 말이다. `이름 없음 고객`이라고 쓰지 않는다. */
export function seatCustomerNoun(name: OperatorCustomerName): string {
  return name.kind === 'unnamed' ? '이름 없는 고객' : `${seatCustomerName(name)} 고객`;
}

/** 이름이 같은 고객이 둘일 수 있어 이름 옆에 적는 번호다. 고객 목록과 같은 꼴이다. */
export function customerNo(workspaceId: string): string {
  return `고객 ${workspaceId}`;
}
