import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import { PageFrame, PageHeader } from './page-frame';

describe('화면 틀의 보이는 화면 표지', () => {
  test('서버가 그린 첫 그림부터 켜져 있어 바닥글이 처음부터 제 폭에 선다', () => {
    const html = renderToStaticMarkup(
      <PageFrame labelledBy='title' width='panels'>
        <PageHeader id='title' title='가온 화면' />
      </PageFrame>
    );
    expect(html).toContain('data-page-frame="panels" data-shown="on"');
  });
});
