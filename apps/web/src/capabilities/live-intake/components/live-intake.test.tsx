import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity, type ReactElement } from 'react';

import type { IntakeStatusV1Response } from '@/api/intake';
import { DemoIntakeServer, LiveIntakeDemo, type DemoRow } from '../__fixtures__/live-intake-demo';

const status = (build: string, asOf: string): IntakeStatusV1Response => ({
  notices: { state: 'fresh', lastPublishedAt: '2026-12-14T01:30:00Z', runningSince: null },
  results: { state: 'fresh', lastPublishedAt: '2026-12-14T01:30:00Z', runningSince: null },
  visible: { openAuctionBuildId: build, roundSummaryBuildId: '1' },
  asOf
});

const row = (id: string, school: string, order: number, area = '김해'): DemoRow => ({
  id,
  school,
  order,
  area,
  arrivedAt: '2026-12-14T01:31:00Z'
});

/** `screen`은 이 실행기에서 전역 document를 잡지 못한다 — 다른 화면 시험과 같이 body에 묶은 질의를 쓴다. */
const ui = () => within(document.body);

const first = [row('10', '김해중앙초등학교', 10), row('11', '장유중학교', 20)];

function mount(server: DemoIntakeServer, initial: IntakeStatusV1Response) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let reloads = 0;
  let current = initial;
  let rows: readonly DemoRow[] = first;
  let mode: 'visible' | 'hidden' = 'visible';
  const ui = (): ReactElement => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <LiveIntakeDemo
          server={server}
          status={current}
          initialRows={rows}
          onReload={() => {
            reloads += 1;
          }}
        />
      </Activity>
    </QueryClientProvider>
  );
  const view = render(ui());
  return {
    poll: (next: IntakeStatusV1Response) => {
      current = next;
      view.rerender(ui());
    },
    /** 화면이 목록을 새로 읽는다. 받아 둔 줄은 모두 버린다. */
    reread: (next: readonly DemoRow[]) => {
      rows = next;
      view.rerender(ui());
    },
    /** Next처럼 화면을 감춰 두었다가 다시 보인다. */
    leaveAndReturn: () => {
      for (mode of ['hidden', 'visible'] as const) view.rerender(ui());
    },
    reloads: () => reloads
  };
}

const schools = () =>
  ui()
    .getAllByRole('listitem')
    .map((item) => item.querySelector('a')?.textContent);

describe('수집 즉시 반영 — 화면에 꽂은 꼴', () => {
  test('활성 build가 바뀌면 바뀐 줄 id를 받고 목록 읽기(ids=)로 줄을 받아 제자리에 끼운다', async () => {
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));

    await waitFor(() =>
      expect(schools()).toEqual(['김해외동초등학교', '김해중앙초등학교', '장유중학교'])
    );
    expect(server.calls).toEqual(['arrivals:41', 'rows:12']);
    expect(ui().getByRole('status').textContent).toBe('새 공고 1건 들어옴');
  });

  test('붙들지 않으면 받은 줄을 같은 렌더에서 끼워 `맨 위로` 칩이 한 번도 그려지지 않는다(#1086)', async () => {
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    // 렌더마다 칩이 DOM에 있었는지 잡는다. 대기열을 거쳐 다음 렌더에 끼우면 그 사이 렌더에 칩이 한 번 나타난다.
    let chipSeen = false;
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes('맨 위로')) chipSeen = true;
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));

    await waitFor(() => expect(schools()[0]).toBe('김해외동초등학교'));
    observer.disconnect();
    expect(chipSeen).toBe(false);
  });

  test('멈추면 받은 줄은 `새 N건 · 맨 위로` 뒤에서 기다리고, 다시 켜면 끼우며 초점이 그 줄 링크로 간다', async () => {
    const user = userEvent.setup();
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    await user.click(ui().getByRole('button', { name: '자동 반영 멈춤' }));
    expect(ui().getByRole('button', { name: '자동 반영 멈춤' }).getAttribute('aria-pressed')).toBe(
      'true'
    );

    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));
    await ui().findByRole('button', { name: '새 공고 1건 · 맨 위로' });
    expect(schools()).toEqual(['김해중앙초등학교', '장유중학교']);

    await user.click(ui().getByRole('button', { name: '자동 반영 멈춤' }));
    await waitFor(() => expect(schools()[0]).toBe('김해외동초등학교'));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('김해외동초등학교'));
    expect(ui().queryByRole('button', { name: '새 공고 1건 · 맨 위로' })).toBeNull();
  });

  test('줄에 초점이 있으면 새 줄이 끼지 않아 초점이 그대로이고, `맨 위로`를 누르면 끼운다', async () => {
    const user = userEvent.setup();
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    const reading = ui().getByRole('link', { name: '장유중학교' });
    act(() => reading.focus());

    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));
    const chip = await ui().findByRole('button', { name: '새 공고 1건 · 맨 위로' });
    expect(document.activeElement).toBe(reading);
    expect(schools()).toEqual(['김해중앙초등학교', '장유중학교']);

    await user.click(chip);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('김해외동초등학교'));
  });

  test('`맨 위로`로 옮긴 초점은 다른 화면에 다녀와도 다시 옮기지 않고, 목록을 새로 읽은 뒤의 `맨 위로`는 다시 옮긴다', async () => {
    const user = userEvent.setup();
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    await user.click(ui().getByRole('button', { name: '자동 반영 멈춤' }));
    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));
    await user.click(await ui().findByRole('button', { name: '새 공고 1건 · 맨 위로' }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('김해외동초등학교'));

    act(() => ui().getByRole('link', { name: '장유중학교' }).focus());
    app.leaveAndReturn();
    expect(document.activeElement?.textContent).toBe('장유중학교');

    // 목록을 새로 읽으면 끼운 차례를 1부터 다시 센다. 차례가 같아도 새로 누른 것이라 초점이 간다.
    app.reread([...first]);
    server.publish('42', '43', '2026-12-14T01:42:30Z', [row('13', '김해삼문초등학교', 5)]);
    app.poll(status('43', '2026-12-14T01:43:00Z'));
    await user.click(await ui().findByRole('button', { name: '새 공고 1건 · 맨 위로' }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('김해삼문초등학교'));
  });

  test('서버가 `reload`를 돌려주면 목록을 그대로 두고 배너를 띄워 누를 때만 다시 읽는다', async () => {
    const user = userEvent.setup();
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    server.tooMany('41', '2026-12-14T01:40:30Z');
    app.poll(status('45', '2026-12-14T01:41:00Z'));

    const banner = await ui().findByRole('button', { name: '새 공고 불러오기' });
    expect(schools()).toEqual(['김해중앙초등학교', '장유중학교']);
    expect(app.reloads()).toBe(0);
    await user.click(banner);
    expect(app.reloads()).toBe(1);
  });

  test('지금 조건에 안 맞게 들어온 줄은 끼우지 않고 머리에 건수와 `조건 지우기`를 둔다', async () => {
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '양산초등학교', 5, '양산')]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));

    await ui().findByText('걸어 둔 조건으로 숨긴 새 공고 1건');
    expect(ui().getByRole('button', { name: '조건 지우기' })).toBeTruthy();
    expect(schools()).toEqual(['김해중앙초등학교', '장유중학교']);
  });

  test('표지를 다시 읽어 시각만 늙으면 낭독 영역 글은 그대로이고 마지막 수집 글만 바뀐다(시계 주입)', async () => {
    const server = new DemoIntakeServer();
    const app = mount(server, status('41', '2026-12-14T01:40:00Z'));
    server.publish('41', '42', '2026-12-14T01:40:30Z', [row('12', '김해외동초등학교', 5)]);
    app.poll(status('42', '2026-12-14T01:41:00Z'));
    await waitFor(() => expect(ui().getByRole('status').textContent).toBe('새 공고 1건 들어옴'));
    const announced = ui().getByRole('status');
    expect(ui().getByText('마지막 수집 11분 전')).toBeTruthy();

    for (const asOf of ['2026-12-14T01:42:00Z', '2026-12-14T01:43:00Z', '2026-12-14T01:44:00Z']) {
      app.poll(status('42', asOf));
      expect(ui().getByRole('status')).toBe(announced);
      expect(announced.textContent).toBe('새 공고 1건 들어옴');
    }
    expect(ui().getByText('마지막 수집 14분 전')).toBeTruthy();
    // 표지를 다시 읽어도 build가 그대로면 바뀐 줄을 다시 묻지 않는다.
    expect(server.calls).toEqual(['arrivals:41', 'rows:12']);
  });
});
