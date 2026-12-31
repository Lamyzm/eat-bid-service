import { EventEmitter } from "node:events";
import { describe, expect, test } from "bun:test";
import type { Response } from "express";

import { disconnectSignalOf, stoppedByDisconnect } from "./disconnect-signal";

function responseOf(state: { destroyed?: boolean; writableFinished?: boolean } = {}) {
  return Object.assign(new EventEmitter(), { destroyed: false, writableFinished: false, ...state }) as unknown as Response & { destroyed: boolean; writableFinished: boolean };
}

const aborted = () => Object.assign(new Error("The operation was aborted"), { name: "AbortError" });

describe("연결이 끊긴 요청의 취소 신호", () => {
  test("답을 다 보내기 전에 연결이 닫히면 끊긴다", () => {
    const response = responseOf();
    const signal = disconnectSignalOf(response);
    expect(signal.aborted).toBe(false);
    response.emit("close");
    expect(signal.aborted).toBe(true);
  });

  test("답을 다 보낸 뒤의 닫힘은 끊긴 것이 아니다", () => {
    const response = responseOf();
    const signal = disconnectSignalOf(response);
    response.writableFinished = true;
    response.emit("close");
    expect(signal.aborted).toBe(false);
  });

  test("신호를 만들기 전에 이미 떠났으면 처음부터 끊긴 신호다", () => {
    expect(disconnectSignalOf(responseOf({ destroyed: true })).aborted).toBe(true);
  });

  test("떠난 클라이언트의 멈춘 실행만 가르고, 연결이 살아 있거나 다른 오류이거나 신호를 받지 않은 요청이면 결함으로 둔다", () => {
    const connected = responseOf();
    disconnectSignalOf(connected);
    expect(stoppedByDisconnect(aborted(), connected)).toBe(false);
    connected.emit("close");
    expect(stoppedByDisconnect(aborted(), connected)).toBe(true);
    expect(stoppedByDisconnect(new Error("계산 결함"), connected)).toBe(false);
    expect(stoppedByDisconnect(aborted(), responseOf({ destroyed: true }))).toBe(false);
  });
});
