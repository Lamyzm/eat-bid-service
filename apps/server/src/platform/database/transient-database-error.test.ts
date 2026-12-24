import { describe, expect, test } from "bun:test";

import { isTransientDatabaseError } from "./transient-database-error";

const driverError = (code: string) => Object.assign(new Error("driver"), { code });

describe("DB 일시 오류 판정", () => {
  test("연결 끊김·서버 재시작·동시성 충돌은 일시 오류다", () => {
    for (const code of ["CONNECTION_CLOSED", "ECONNRESET", "08006", "57P01", "40P01", "40001", "55P03"]) {
      expect(isTransientDatabaseError(driverError(code))).toBe(true);
    }
  });

  test("권한·표 없음·문장 취소·연결 수 초과와 우리 오류는 일시 오류가 아니다", () => {
    for (const code of ["42501", "42P01", "57014", "53300"]) expect(isTransientDatabaseError(driverError(code))).toBe(false);
    expect(isTransientDatabaseError(new TypeError("행 계약 위반"))).toBe(false);
    expect(isTransientDatabaseError("문자열")).toBe(false);
  });

  test("adapter가 감싼 원인까지 따라가고 순환하는 원인에서 멈춘다", () => {
    expect(isTransientDatabaseError(new Error("감싼 오류", { cause: driverError("57P01") }))).toBe(true);
    const loop = new Error("순환");
    loop.cause = loop;
    expect(isTransientDatabaseError(loop)).toBe(false);
  });
});
