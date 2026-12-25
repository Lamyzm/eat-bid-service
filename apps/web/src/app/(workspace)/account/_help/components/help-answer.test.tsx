import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import type { ComponentProps } from 'react';

import { HelpAnswer } from './help-answer';

describe('이용권 연장 도움말', () => {
  test('문의 번호가 있을 때만 전화로 문의하라고 하고, 없으면 번호를 남길 자리나 남긴 번호를 말한다', () => {
    const text = (inquiry: ComponentProps<typeof HelpAnswer>['inquiry']) =>
      render(<HelpAnswer id='extend' inquiry={inquiry} />).container.textContent;
    expect(text('call-us')).toContain('전화로 문의해 주세요');
    expect(text('leave-number')).toContain('로그인과 연락처 칸에 번호를 남겨 주시면');
    expect(text('we-call')).toContain('남겨 주신 번호로 알려 드릴게요');
    for (const route of ['leave-number', 'we-call'] as const)
      expect(text(route)).not.toContain('문의해 주세요');
    expect(text(null)?.trim()).toBe('입금이 확인되면 연장돼요.');
  });
});
