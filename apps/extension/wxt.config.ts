import { defineConfig } from 'wxt';

import { formatFindings, scanOutputDirectory } from './scripts/forbidden-scan.mjs';

// 확장의 표면은 크롬 사이드 패널 하나다(ADR 0078 결정 2). eaT 화면 위에 덧그리지 않으므로 이 조각에서는
// content script도 host 권한도 두지 않는다. eaT 공고 화면을 읽는 권한은 그 기능을 들이는 조각(#270)이 더한다.
// contextMenus는 확장 단추 메뉴의 "연습 화면" 항목 하나에만 쓴다(#269 범위 추가).
export default defineConfig({
  srcDir: 'src',
  browser: 'chrome',
  manifestVersion: 3,
  manifest: {
    name: 'eatbid',
    description: 'eaT 화면 옆 사이드 패널에 eatbid 값을 띄운다.',
    permissions: ['sidePanel', 'contextMenus'],
    action: { default_title: 'eatbid 열기' },
  },
  hooks: {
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
    // 설치용 zip 이름에 버전을 붙여 사용자가 어떤 판을 깔았는지 알 수 있게 한다(ADR 0078 결정 6).
    artifactTemplate: 'eatbid-extension-{{version}}-{{browser}}.zip',
  },
});
