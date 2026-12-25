import { expect, test } from 'bun:test';
import { Glob } from 'bun';

const SOURCE = `${import.meta.dir}/../..`;

// Tailwind의 `group-has-*`·`peer-has-*`(`not`을 낀 것도)와 `has-[…]:**:`는 `…:has(…) *`로 끝나는 규칙을 만든다. 끝이 `*`이면 그 부품이 없는 화면에서도 DOM이 조금 바뀔 때마다 브라우저가
// 화면 전체의 스타일을 다시 셈한다(#1405: 스위치 한 번에 1,627요소, 고친 뒤 247요소). 같은 뜻을 `[:where([data-slot=…]):has(…)_&]:`로 적는다.
test('묶음의 속을 물어 화면 전체의 스타일을 다시 셈하게 만드는 Tailwind 클래스를 쓰지 않는다', async () => {
  const found: string[] = [];
  for await (const path of new Glob('**/*.{ts,tsx,css}').scan(SOURCE)) {
    if (path.endsWith('.test.ts')) continue;
    if (
      /\b(?:group|peer)(?:-not)?-has-|\bhas-\[[^\]]*\](?:\/[\w-]+)?:\*\*:/.test(
        await Bun.file(`${SOURCE}/${path}`).text()
      )
    )
      found.push(path);
  }
  expect(found).toEqual([]);
});
