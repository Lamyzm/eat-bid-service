import { describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { POLICY_EDITIONS } from '../_utils/policy-editions';

import { PolicyDocument } from './policy-document';

const TEXT_BLOCKS = 'h2, h3, p, li, th, td, caption';

/**
 * 방침의 문장이 아닌 자리다. 10절 연락처는 사업자 정보가 정해 모든 방침이 함께 바뀌고, 13절의 이전 방침 링크와 변경 표는 방침 목록에서
 * 나온다(`present-policy.test.ts`가 지킨다).
 */
const NOT_POLICY_TEXT = '#privacy-officer ~ *, #privacy-change ~ :not(p)';

/** 화면에 보이는 글을 문단·목록·칸마다 한 줄로 적는다. */
function textLines(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll(TEXT_BLOCKS)]
    .filter((block) => block.querySelector(TEXT_BLOCKS) === null && !block.closest(NOT_POLICY_TEXT))
    .map((block) => block.textContent ?? '');
}

describe('방침마다의 본문 글', () => {
  // 이미 시행한 방침의 스냅숏이 바뀌면 새로 적지 말고 문장을 되돌린다. 바꿀 문장은 새 방침에 적는다.
  // 처리 내용이 그대로인 설명 수정만 예외다(docs/product/legal/README.md 7절).
  test('시행한 방침의 글은 그대로 남는다', () => {
    // 시행일은 병합 직전에 바꾸므로 열쇠로 쓰지 않는다. 열쇠가 바뀌면 bun이 새 스냅숏을 만들고 통과해 글을 견주지 않는다.
    for (const [index, edition] of POLICY_EDITIONS.entries()) {
      const { container } = render(<PolicyDocument edition={edition} />);
      expect(textLines(container).join('\n')).toMatchSnapshot(`${index + 1}번째 방침`);
      cleanup();
    }
  });
});
