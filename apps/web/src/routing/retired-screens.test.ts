import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';

import { Glob } from 'bun';

const SRC = join(import.meta.dir, '..');

/** 옛 화면의 주소 글자(`/review`·`/analysis`, 지역 상세 `/analysis/areas`는 살아 있다)이거나 옛 주소를 만드는 함수의 import다. API·화면 모듈 경로(`@/api/analysis`)는 `@`로 시작해 걸리지 않는다. */
const RETIRED =
  /['"`]\/(?:review|analysis(?!\/areas))(?:['"`/?#])|import [^;]*\bbuild(?:Analysis|National)Route\b/u;

/** 주석은 옛 주소를 설명할 수 있다. */
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gmu;

/** 옛 화면 자신이다. #1185가 폴더째 지운다. */
const RETIRED_SCREENS = ['app/(workspace)/review/'];

/** 옛 주소를 아직 아는 파일과 그 까닭이다. 고객이 누르는 것은 월간 리포트 하나뿐이다(#1403 인수 기준). 지우면 여기서도 지운다. */
const KNOWN: Readonly<Record<string, string>> = {
  'routing/analysis.ts': '지역 상세가 아직 쓰는 옛 주소 함수다. 아래 지역 상세 셋이 바뀌면 지운다.',
  'app/(workspace)/analysis/areas/[eligibilityAreaId]/_components/area-heading.tsx':
    '`내 지역에서 보기`다. 옛 주소는 같은 지역 상세로 돌아온다(#1509). 지역 화면 판에서 지운다.',
  'app/(workspace)/analysis/areas/[eligibilityAreaId]/_siblings/components/sibling-areas.tsx':
    '`전국에서 다른 지역 보기`다. 옛 주소는 홈으로 간다(#1509). 지역 화면 판에서 지운다.',
  'app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-area.ts':
    '빵부스러기의 `심화 분석`·`전국`·시도 조각이다. 옛 주소는 홈으로 간다(#1509). 지역 화면 판에서 지운다.',
  'routing/monthly-report.ts':
    '월별 리포트를 보이는 화면이 아직 옛 성적뿐이라 결과의 `M월 리포트`가 연다. 내 계정의 지난 리포트(#1092)가 서면 바꾼다.',
  'entities/auction-ledger/utils/review-href.ts':
    '옛 성적 화면과 운영 화면이 함께 쓰는 판의 주소 자료형이다(#1185).'
};

async function filesWithRetiredAddress(): Promise<readonly string[]> {
  const found: string[] = [];
  for await (const entry of new Glob('**/*.{ts,tsx}').scan(SRC)) {
    const file = entry.replaceAll('\\', '/');
    if (/\.test\.tsx?$|__fixtures__/u.test(file)) continue;
    if (RETIRED_SCREENS.some((screen) => file.startsWith(screen))) continue;
    const code = (await Bun.file(join(SRC, file)).text()).replaceAll(COMMENT, '');
    if (RETIRED.test(code)) found.push(file);
  }
  return found.toSorted();
}

describe('옛 성적·심화 분석 화면(#1403)', () => {
  test('월간 리포트 말고는 고객 화면의 링크·단추·단축키가 옛 화면 주소로 가지 않는다', async () => {
    expect(await filesWithRetiredAddress()).toEqual(Object.keys(KNOWN).toSorted());
  });
});
