import { describe, expect, test } from 'bun:test';
import { render, waitFor } from '@testing-library/react';
import { Activity } from 'react';

import { WorkspacePage } from './workspace-page';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { DockSlotHost, DockSlotsProvider, HeaderSlot } from '@/shared/ui/workspace-dock-slots';

function Shell({ at, late = false }: { at: 'home' | 'work'; late?: boolean }) {
  return (
    <DockSlotsProvider>
      <DockSlotHost slot='header' />
      <WorkspacePage>
        <Activity mode={at === 'home' ? 'visible' : 'hidden'}>
          <HeaderSlot>사업장 고르기</HeaderSlot>
          <PageFrame key={late ? 'late' : 'first'} labelledBy='home' width='panels'>
            <PageHeader id='home' title='가온 홈' />
          </PageFrame>
        </Activity>
        <Activity mode={at === 'work' ? 'visible' : 'hidden'}>
          <PageFrame labelledBy='work' width='flow'>
            <PageHeader id='work' title='가온 공고' />
          </PageFrame>
        </Activity>
      </WorkspacePage>
    </DockSlotsProvider>
  );
}

function shownOf(container: HTMLElement) {
  const at = (selector: string) => container.querySelector(selector)?.getAttribute('data-shown');
  return [at("[data-page-frame='panels']"), at('[data-header-slot]')];
}

describe('셸의 본문 자리', () => {
  test('다른 화면으로 옮기면 숨은 화면의 표지를 끄고 돌아오면 다시 켠다', async () => {
    const screen = render(<Shell at='home' />);
    expect(shownOf(screen.container)).toEqual(['on', 'on']);
    screen.rerender(<Shell at='work' />);
    await waitFor(() => expect(shownOf(screen.container)).toEqual(['off', 'off']));
    screen.rerender(<Shell at='home' />);
    await waitFor(() => expect(shownOf(screen.container)).toEqual(['on', 'on']));
  });

  test('숨은 화면에 내용이 늦게 도착해도 그 화면의 표지는 꺼져 있다', async () => {
    const screen = render(<Shell at='home' />);
    screen.rerender(<Shell at='work' />);
    await waitFor(() => expect(shownOf(screen.container)).toEqual(['off', 'off']));
    const early = screen.container.querySelector("[data-page-frame='panels']");
    screen.rerender(<Shell at='work' late />);
    await waitFor(() => {
      const late = screen.container.querySelector("[data-page-frame='panels']");
      expect(late).not.toBe(early);
      expect(late?.getAttribute('data-shown')).toBe('off');
    });
  });

  test('숨은 화면의 안쪽에 머리 조각이 늦게 도착해도 그 표지는 꺼져 있고, 보이는 화면에 도착한 것은 켜져 있다', async () => {
    const shell = (at: 'home' | 'work', ready: boolean) => (
      <WorkspacePage>
        <Activity mode={at === 'home' ? 'visible' : 'hidden'}>
          <section>{ready ? <span data-header-slot='' data-shown='on' /> : null}</section>
        </Activity>
      </WorkspacePage>
    );
    const mark = (container: HTMLElement) =>
      container.querySelector('[data-header-slot]')?.getAttribute('data-shown');
    const hidden = render(shell('home', false));
    hidden.rerender(shell('work', false));
    hidden.rerender(shell('work', true));
    await waitFor(() => expect(mark(hidden.container)).toBe('off'));
    const visible = render(shell('home', false));
    visible.rerender(shell('home', true));
    await Promise.resolve();
    expect(mark(visible.container)).toBe('on');
  });

  test('보이는 화면 안의 칸이 숨거나 자리를 옮겨도 화면의 표지는 켜져 있다', async () => {
    const screen = render(<Shell at='home' />);
    const heading = screen.container.querySelector('h1');
    if (heading === null) throw new Error('제목이 없습니다');
    heading.style.display = 'none';
    heading.style.translate = '10px 0';
    await Promise.resolve();
    expect(shownOf(screen.container)).toEqual(['on', 'on']);
  });
});
