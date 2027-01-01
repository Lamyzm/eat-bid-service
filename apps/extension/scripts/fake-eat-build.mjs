/** @module 책임: 확장을 127.0.0.1의 가짜 eaT에 붙게 빌드한다. 배포 zip 빌드와 사이트·eaT 주소, 산출 폴더만 다르다. */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** `output`은 `.output` 아래 산출 폴더의 이름이다. 빌드한 폴더의 절대 경로를 돌려준다. */
export function buildWithFakeEat({ siteOrigin, eatOrigin, output }) {
  const result = spawnSync("pnpm", ["exec", "wxt", "build"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    // 부르는 도구의 표준 출력은 결과일 수 있어 빌드의 글은 표준 오류로 보낸다.
    stdio: ["ignore", 2, 2],
    shell: process.platform === "win32",
    env: { ...process.env, EATBID_EXTENSION_SITE_ORIGIN: siteOrigin, EATBID_EXTENSION_TEST_EAT_ORIGIN: eatOrigin, EATBID_EXTENSION_OUTPUT: output },
  });
  if (result.status !== 0) throw new Error("확장을 빌드하지 못했습니다");
  return fileURLToPath(new URL(`../.output/${output}`, import.meta.url));
}
