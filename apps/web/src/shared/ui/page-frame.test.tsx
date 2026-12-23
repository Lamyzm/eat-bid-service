import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import { Activity } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { PageFrame, PageHeader } from './page-frame';

function Screen({ shown }: { shown: boolean }) {
  return (
    <Activity mode={shown ? 'visible' : 'hidden'}>
      <PageFrame labelledBy='title' width='panels'>
        <PageHeader id='title' title='가온 화면' />
      </PageFrame>
    </Activity>
  );
}

describe('화면 틀의 보이는 화면 표지', () => {
  test('서버가 그린 첫 그림부터 켜져 있어 바닥글이 처음부터 제 폭에 선다', () => {
    expect(renderToStaticMarkup(<Screen shown />)).toContain('data-shown="on"');
  });

  test('다른 화면으로 옮겨 숨으면 꺼지고 돌아오면 다시 켜진다', () => {
    const screen = render(<Screen shown />);
    const frame = screen.container.querySelector('[data-page-frame]');
    expect(frame?.getAttribute('data-shown')).toBe('on');
    screen.rerender(<Screen shown={false} />);
    expect(frame?.getAttribute('data-shown')).toBe('off');
    screen.rerender(<Screen shown />);
    expect(frame?.getAttribute('data-shown')).toBe('on');
  });
});
