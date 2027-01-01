import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ART_FAMILIES, ART_SOURCES, SCREEN_ART_KEYS } from "./art.js";
import { CUSTOMER_STATES, type CustomerStateCode } from "./customer-states.js";
import { OPERATOR_REASONS } from "./operator-reasons.js";
import { PASS_STATUS_LABELS } from "./pass-status.js";

const doc = readFileSync(path.join(import.meta.dir, "../../../docs/product/state-words.md"), "utf8");

/** 정본 문서의 한 절에 있는 표의 첫 칸 코드(백틱 안)를 모은다. */
function tableCodes(heading: string): string[] {
  const start = doc.indexOf(heading);
  const end = doc.indexOf("\n### ", start + heading.length);
  const section = doc.slice(start, end === -1 ? doc.indexOf("\n## ", start) : end);
  return [...section.matchAll(/^\| `([a-z0-9.*-]+)` \|/gmu)].map((match) => match[1]!);
}

describe("상태 사전과 정본 문서", () => {
  test("§3.1 고객 상태 표의 코드가 사전에 모두 있고 사전에 표 밖의 코드가 없다", () => {
    const documented = tableCodes("### 3.1 고객이 보는 상태");
    const codes = Object.keys(CUSTOMER_STATES);
    expect(documented.length).toBeGreaterThan(20);
    for (const code of documented) {
      if (code.endsWith(".*")) expect(codes.some((candidate) => candidate.startsWith(code.slice(0, -1)))).toBe(true);
      else expect(codes).toContain(code);
    }
    const prefixes = documented.filter((code) => code.endsWith(".*")).map((code) => code.slice(0, -1));
    for (const code of codes) expect(documented.includes(code) || prefixes.some((prefix) => code.startsWith(prefix))).toBe(true);
  });

  test("§3.2 운영자 원인 코드 표와 사전의 코드가 같다", () => {
    const documented = tableCodes("### 3.2 운영자만 보는 원인 코드와 고객 말의 짝");
    expect(new Set(Object.keys(OPERATOR_REASONS))).toEqual(new Set(documented));
  });

  test("정본 표의 고객 상태 제목을 사전이 그대로 쓴다", () => {
    for (const state of Object.values(CUSTOMER_STATES)) {
      if (typeof state.title !== "string" || state.code.startsWith("block.empty.")) continue;
      const row = doc.split(/\r?\n/u).find((line) => line.startsWith(`| \`${state.code}\` |`));
      const documented = row?.split("|")[3]?.trim();
      expect(documented).toBe(state.title);
    }
  });
});

describe("그림 열쇠", () => {
  test("같은 그림 열쇠를 두 상태가 쓰지 않는다", () => {
    const keys = Object.values(CUSTOMER_STATES).map((state) => state.art);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("고른 그림의 이모지와 Tabler 아이콘도 두 열쇠가 나눠 쓰지 않는다", () => {
    const sources = Object.values(ART_SOURCES);
    expect(new Set(sources.map((source) => source!.emoji)).size).toBe(sources.length);
    expect(new Set(sources.map((source) => source!.tabler)).size).toBe(sources.length);
  });

  test("그림 원천이 있는 열쇠는 모두 사전의 상태나 문 화면이 쓰는 열쇠다", () => {
    const used = new Set([...Object.values(CUSTOMER_STATES).map((state) => state.art), ...SCREEN_ART_KEYS]);
    for (const key of Object.keys(ART_SOURCES)) expect(used.has(key as never)).toBe(true);
  });

  test("문 화면 그림 열쇠는 상태 사전의 어느 상태도 쓰지 않는다", () => {
    const used = new Set(Object.values(CUSTOMER_STATES).map((state) => state.art));
    for (const key of SCREEN_ART_KEYS) expect(used.has(key)).toBe(false);
    expect(ART_SOURCES.welcome).toEqual({ emoji: "\u{1F389}", tabler: "confetti" });
  });

  test("묶음의 라이선스 전문 파일이 패키지 안에 있다", () => {
    for (const family of Object.values(ART_FAMILIES)) {
      if (family.licenseFile === null) continue;
      expect(readFileSync(path.join(import.meta.dir, "..", family.licenseFile), "utf8").length).toBeGreaterThan(100);
    }
  });

  test("토스페이스는 출처 표시가 있고 움직이지 않는다", () => {
    expect(ART_FAMILIES.tossface.attribution).toBe("토스팀에서 제공한 토스페이스");
    expect(ART_FAMILIES.tossface.animation).toBe("never");
  });
});

describe("운영자 원인 코드와 고객 말의 짝", () => {
  test("값이 보이는 원인은 고객에게 값 종류 이름을 내보내지 않는다", () => {
    expect(OPERATOR_REASONS["value.learned"].customer).toEqual({ kind: "value" });
    expect(OPERATOR_REASONS["value.formula"].customer).toEqual({ kind: "value" });
    for (const state of Object.values(CUSTOMER_STATES)) {
      expect(JSON.stringify(state)).not.toContain("학습 값");
      expect(JSON.stringify(state)).not.toContain("계산식 값");
    }
  });

  test("만료 7일 전은 값 아래 칩으로 고객 상태 `value.pass-ending`을 붙인다", () => {
    expect(OPERATOR_REASONS["pass.ending"].customer).toEqual({ kind: "value", chip: "value.pass-ending" });
  });

  test("짝으로 가리키는 고객 상태가 모두 사전에 있다", () => {
    for (const reason of Object.values(OPERATOR_REASONS)) {
      const view = reason.customer;
      const codes: CustomerStateCode[] = view.kind === "state" ? [...view.states] : view.chip ? [view.chip] : [];
      for (const code of codes) expect(CUSTOMER_STATES[code]).toBeDefined();
    }
  });
});

describe("문구 규칙", () => {
  const texts = Object.values(CUSTOMER_STATES).flatMap((state) => [state.title, state.label, ...state.actions.map((action) => action.label)]).filter((text): text is string => typeof text === "string");

  test("변명·안심 꼬리를 붙이지 않는다", () => {
    for (const text of texts) expect(text).not.toMatch(/잠시 뒤|걱정|다시 시도해 주세요/u);
  });

  test("이용권이 없는 계정은 `이용권 없음`, 만료는 `이용권 만료`로 쓴다", () => {
    expect(CUSTOMER_STATES["value.pass-waiting"].title).toBe("이용권 없음");
    expect(CUSTOMER_STATES["value.pass-waiting"].label).toBe("이용권 없음");
    expect(CUSTOMER_STATES["value.pass-ended"].title).toBe("이용권 만료");
    expect(CUSTOMER_STATES["value.pass-ended"].label).toBe("이용권 만료");
    expect(PASS_STATUS_LABELS).toEqual({ waiting: "이용권 없음", active: "이용 중", ending: "만료 7일 전", ended: "이용권 만료" });
    expect(OPERATOR_REASONS["pass.waiting"].label).toBe("이용권 없음");
    for (const text of texts) expect(text).not.toBe("입금 확인 전");
  });

  test("`이용권이 없어요`를 쓰지 않는다", () => {
    for (const text of texts) expect(text).not.toContain("이용권이 없어요");
  });

  test("입금 계좌 줄은 이용권 세 상태에만 붙는다", () => {
    const withBank = Object.values(CUSTOMER_STATES).filter((state) => state.lines.includes("bank")).map((state) => state.code);
    expect(withBank.sort()).toEqual(["value.pass-ended", "value.pass-ending", "value.pass-waiting"]);
  });

  test("계산 전 상태에는 문의 줄도 다시 볼 시각도 두지 않는다", () => {
    expect(CUSTOMER_STATES["value.not-yet"].lines).toEqual([]);
    expect(CUSTOMER_STATES["value.not-yet"].actions).toEqual([]);
  });
});

describe("도움말 anchor", () => {
  const linked = Object.values(CUSTOMER_STATES).filter((state) => state.help !== undefined);

  test("anchor 이름은 표지 코드의 점을 하이픈으로 바꾼 것이고 겹치지 않는다", () => {
    for (const state of linked) expect(state.help).toBe(state.code.replaceAll(".", "-"));
    expect(new Set(linked.map((state) => state.help)).size).toBe(linked.length);
  });

  test("정본 문서의 잇는 표지 목록과 사전이 같다", () => {
    const start = doc.indexOf("- **도움말 anchor**");
    const section = doc.slice(start, doc.indexOf("\n\n", start));
    const listed = section.slice(section.indexOf("잇는 표지:")).matchAll(/`([a-z0-9.-]+)`/gu);
    expect(new Set([...listed].map((match) => match[1]))).toEqual(new Set(linked.map((state) => state.code)));
  });

  test("값·사업장·확장 연결 표지만 도움말로 잇는다(화면 고장·단추로 풀리는 표지·빈 목록·첫 공고 안내는 잇지 않는다)", () => {
    for (const state of Object.values(CUSTOMER_STATES)) {
      // `지역 미정`은 지금 서버가 내지 않는 상태라 고객이 이 표지로 도움말을 찾을 일이 없다(ADR 0156). 표지를 지우면 이 예외도 지운다(#1645).
      const solvable = /^(value|business|firm|eatbid|eat)\./u.test(state.code) && state.code !== "value.area-unset";
      expect(state.help !== undefined, state.code).toBe(solvable);
    }
  });
});
