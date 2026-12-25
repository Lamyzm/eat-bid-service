import { afterEach, expect, test } from "bun:test";
import { getDefaultAutoSelectFamilyAttemptTimeout, setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { bootstrap } from "./main";

const nodeEnv = process.env.NODE_ENV;
const attemptTimeout = getDefaultAutoSelectFamilyAttemptTimeout();

afterEach(() => {
  process.env.NODE_ENV = nodeEnv;
  setDefaultAutoSelectFamilyAttemptTimeout(attemptTimeout);
});

test("서버는 앱을 조립하기 전에 바깥 연결 대기를 정한다", async () => {
  // 환경 검사에서 멈추게 해 DB와 포트를 열지 않고 시작 순서만 본다.
  process.env.NODE_ENV = "invalid";

  await expect(bootstrap()).rejects.toThrow();
  expect(getDefaultAutoSelectFamilyAttemptTimeout()).toBe(2_500);
});
