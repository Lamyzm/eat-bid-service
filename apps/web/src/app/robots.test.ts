import { describe, expect, it } from 'bun:test';

import robots from './robots';

describe('검색엔진 robots 규칙', () => {
  it('랜딩은 끝 고정 경로로만 열어 업무 화면과 API가 같이 열리지 않는다', () => {
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(rule?.allow).toContain('/$');
    expect(rule?.allow).not.toContain('/');
    expect(rule?.disallow).toBe('/');
  });

  it('공개 고지 문서와 도움말은 그대로 연다', () => {
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(rule?.allow).toEqual(
      expect.arrayContaining(['/privacy', '/terms', '/help', '/help/trouble', '/help/install'])
    );
  });

  it('투찰 기록과 공유 그림은 읽는 것만 열고 sitemap에는 싣지 않는다', () => {
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0] : rules;
    expect(rule?.allow).toEqual(expect.arrayContaining(['/r/', '/share/']));
  });
});
