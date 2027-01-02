/** @module 책임: e2e가 쓰는 확장 산출물을 가짜 Server·가짜 eaT 주소(127.0.0.1)로 빌드한다. */
import { E2E_FAKE_EAT_ORIGIN, E2E_SITE_ORIGIN } from "../e2e/ports.mjs";
import { buildWithFakeEat } from "./fake-eat-build.mjs";

buildWithFakeEat({ siteOrigin: E2E_SITE_ORIGIN, eatOrigin: E2E_FAKE_EAT_ORIGIN, output: "chrome-mv3" });
