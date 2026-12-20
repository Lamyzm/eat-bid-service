import { describe, expect, mock, test } from 'bun:test';
import { renderToString } from 'react-dom/server';

// 시험 실행기는 happy-dom이 window를 깔아 NumberFlow가 브라우저로 판정하고 서버 그림을 비운다. Next 서버 build는 export 조건으로
// 서버를 고르므로 같은 판정을 여기서 고정해 서버가 그리는 첫 그림을 본다.
await mock.module('esm-env', () => ({ BROWSER: false, DEV: false, NODE: true }));
const { FlowNumber } = await import('./flow-number');

describe('굴러가는 숫자(flow-number)', () => {
  test('서버가 그린 첫 그림에 다 된 숫자 글자가 그대로 있다', () => {
    const html = renderToString(<FlowNumber value='88.6419' kind={{ kind: 'value-percent' }} />);
    expect(html).toContain('88.642%');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('tracking-number');
  });

  test('eatbid 값은 소수 셋에서 버리고 건수는 쉼표와 단위를 붙인다', () => {
    const bid = renderToString(<FlowNumber value='88.5859' kind={{ kind: 'bid-value-percent' }} />);
    expect(bid).toContain('88.585%');
    const count = renderToString(<FlowNumber value={1234} kind={{ kind: 'count', unit: '건' }} />);
    expect(count).toContain('1,234건');
  });
});
