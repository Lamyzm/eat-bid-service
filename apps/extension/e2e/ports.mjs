// 이 PC(Windows)는 4401~4600을 예약해 두어 열린 4601~4617 대역의 값을 기본으로 쓴다. 다른 기기는 환경 값으로 바꾼다.
export const E2E_FAKE_EAT_PORT = process.env.EATBID_FAKE_EAT_PORT ?? "4611";
export const E2E_FAKE_SERVER_PORT = process.env.EATBID_FAKE_SERVER_PORT ?? "4612";
export const E2E_FAKE_EAT_ORIGIN = `http://127.0.0.1:${E2E_FAKE_EAT_PORT}`;
export const E2E_SITE_ORIGIN = `http://127.0.0.1:${E2E_FAKE_SERVER_PORT}`;
