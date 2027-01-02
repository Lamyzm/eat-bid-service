import { defineConfig } from 'wxt';

import { EXTENSION_PUBLIC_KEY } from './scripts/extension-identity.mjs';
import { formatFindings, scanOutputDirectory } from './scripts/forbidden-scan.mjs';
import { MANIFEST_ICONS } from './scripts/icon-sizes.mjs';

// 값과 안내를 보이는 화면은 크롬 사이드 패널 하나다(ADR 0078 결정 2). eaT에는 공고 상세에서 그 패널을 여는 단추 하나만 그린다(ADR 0155). content script 둘은 eaT 화면의
// 공고번호·로그인 업체·판정을 읽고, 사용자가 누를 때만 금액 칸 하나에 값을 넣거나(ADR 0077) 누른 공고를 연다(ADR 0143) — 페이지 쪽(MAIN world) 하나가 Nexacro 값을 꺼내고 격리 쪽 하나가 패널에 넘긴다(#280). contextMenus는 확장 단추 메뉴의 "연습 화면" 항목 하나에만 쓴다(#269).
//
// 사이트 주소는 빌드 때 정한다. 배포 zip은 운영 사이트이고, 시험 빌드(scripts/fake-eat-build.mjs)만 가짜 eaT 주소를 넣는다. e2e는 사이트도
// 127.0.0.1의 가짜 Server이고, 체험 계정 시험대는 운영 사이트다. 권한은 그 주소에만 준다 — 로그인은 사이트의 세션 쿠키를 그대로 쓰므로(ADR 0032) 확장이 그 쿠키를
// 실어 보낼 곳은 우리 사이트 하나여야 한다.
const SITE_ORIGIN = new URL(process.env.EATBID_EXTENSION_SITE_ORIGIN ?? 'https://eatbid.net').origin;
// 크롬 웹 스토어는 manifest에 `key`가 있는 zip을 받지 않는다("key field is not allowed in manifest") — 스토어가 id를 정한다(ADR 0079).
// 그래서 스토어에 올리는 zip만 `key`를 빼고 만든다(scripts/build-store-zip.mjs). WXT의 빌드 mode를 바꾸면 production이 아니라서 로그
// 코드가 번들에 남으므로, mode는 그대로 두고 이 값 하나로 `key`·산출 폴더·zip 이름만 가른다. 번들은 직접 설치용과 같다.
const FOR_STORE = process.env.EATBID_EXTENSION_FOR_STORE === '1';
// 시험 빌드가 배포용 산출물을 덮지 않게 폴더 이름을 정한다(scripts/fake-eat-build.mjs).
const OUTPUT = process.env.EATBID_EXTENSION_OUTPUT ?? 'chrome-mv3';
const EAT_MATCHES = ['https://ns.eat.co.kr/*'];
const TEST_EAT_ORIGIN = process.env.EATBID_EXTENSION_TEST_EAT_ORIGIN;
// 쓸 eaT 탭이 없을 때 여는 첫 화면이다(ADR 0143). eaT에는 공고별 주소가 없다. 시험 빌드에서는 가짜 eaT의 첫 화면이다.
const EAT_START_URL = TEST_EAT_ORIGIN === undefined ? 'https://ns.eat.co.kr/NeaT/eats/index.html' : new URL('/eat/start', TEST_EAT_ORIGIN).toString();
const eatMatches = TEST_EAT_ORIGIN === undefined ? EAT_MATCHES : [...EAT_MATCHES, `${new URL(TEST_EAT_ORIGIN).origin}/*`];

export default defineConfig({
  srcDir: 'src',
  outDirTemplate: FOR_STORE ? 'chrome-mv3-store' : OUTPUT,
  browser: 'chrome',
  manifestVersion: 3,
  manifest: {
    name: 'eatbid',
    description: 'eaT 화면 옆 사이드 패널에 eatbid 값을 띄운다.',
    permissions: ['sidePanel', 'contextMenus'],
    // 사이드 패널(`chrome.sidePanel.setPanelBehavior`)은 Chrome 114부터 있다. 그보다 낮은 크롬에는 스토어가 설치를 막게 한다.
    // 웹의 내 계정·도움말은 같은 판(SIDE_PANEL_MIN_CHROMIUM)으로 안내를 띄운다(ADR 0126, #1115).
    minimum_chrome_version: '114',
    // eaT는 content script matches로만 붙고 host 권한을 주지 않는다. 권한이 있으면 background가 사용자 eaT 쿠키로 eaT에
    // 요청할 수 있게 되어, eaT 저장 주소를 부르지 않는다는 약속(ADR 0077)이 코드 규율에만 기대게 된다.
    host_permissions: [`${SITE_ORIGIN}/*`],
    // eatbid 사이트만 확장에 말을 걸 수 있다(ADR 0143). `ids`를 적지 않아 다른 확장은 걸지 못한다. 권한이 아니라 받는 쪽의 허용 목록이라
    // 사용자에게 다시 묻지 않는다.
    externally_connectable: { matches: [`${SITE_ORIGIN}/*`] },
    // id를 고정한다. Server의 Origin 허용 목록(`CORS_ORIGINS`)에 확장 origin을 정확히 적어야 관측을 남길 수 있다(#272).
    ...(FOR_STORE ? {} : { key: EXTENSION_PUBLIC_KEY }),
    // 아이콘 PNG는 art/icon.svg에서 scripts/write-icons.mjs로 만든다. 128은 스토어 등록 아이콘과 같은 파일이다.
    icons: { ...MANIFEST_ICONS },
    action: { default_title: 'eatbid 열기', default_icon: { ...MANIFEST_ICONS } },
  },
  vite: () => ({ define: { EATBID_SITE_ORIGIN: JSON.stringify(SITE_ORIGIN), EATBID_EAT_START_URL: JSON.stringify(EAT_START_URL) } }),
  hooks: {
    // content script의 matches는 진입점 파일이 아니라 여기서 정한다. 시험 빌드만 가짜 eaT 주소를 더해야 해서다.
    'build:manifestGenerated': (_wxt, manifest) => {
      for (const script of manifest.content_scripts ?? []) script.matches = eatMatches;
    },
    // 모든 빌드(zip·e2e 포함)가 끝나는 자리에서 산출물을 훑는다. 여기서 던지면 zip이 만들어지지 않는다(ADR 0077).
    'build:done': (wxt) => {
      const report = scanOutputDirectory(wxt.config.outDir);
      if (report.findings.length) {
        throw new Error(`확장 금지 검사가 실패했습니다(ADR 0077):\n${formatFindings(report.findings)}`);
      }
      wxt.logger.info(`확장 금지 검사 통과: 산출물 파일 ${report.scannedCount}개`);
    },
  },
  zip: {
    // zip 이름에 버전을 붙여 사용자가 어떤 버전을 깔았는지 알 수 있게 한다(ADR 0078 결정 6). 스토어용은 `-chrome-store.zip`이다.
    artifactTemplate: FOR_STORE ? 'eatbid-extension-{{version}}-{{browser}}-store.zip' : 'eatbid-extension-{{version}}-{{browser}}.zip',
  },
});
