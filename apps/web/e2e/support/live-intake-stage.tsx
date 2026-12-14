/**
 * @module 책임: live-intake 조립(`LiveIntakeDemo`)을 Chromium 빈 쪽에 올리는 시험 무대다. 화면(W2·R2)이 아직 없으므로 실제 배치에서
 * 흔들림(layout shift)·초점·멈춤을 재려면 부품을 따로 묶어 올린다. `live-intake.spec.ts`가 `bun build`로 묶어 `page.setContent`에 싣는다.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import type { IntakeStatusV1Response } from '@/api/intake';
import {
  DemoIntakeServer,
  LiveIntakeDemo,
  type DemoRow
} from '@/capabilities/live-intake/__fixtures__/live-intake-demo';

declare global {
  interface Window {
    liveIntake?: {
      /** build가 `since`에서 `through`로 바뀌며 줄이 들어왔고, 표지를 다시 읽었다. */
      publish: (since: string, through: string, asOf: string, rows: readonly DemoRow[]) => void;
      /** build가 바뀌었는데 서버가 비교할 수 없다고(`reload`) 답한다. */
      tooMany: (since: string, through: string, asOf: string) => void;
      reloads: () => number;
      /** 새 공고 갈래의 수집 상태만 바꾼다(늦음·모름 화면 확인용). */
      setNotices: (lane: IntakeStatusV1Response['notices']) => void;
    };
  }
}

const status = (build: string, asOf: string): IntakeStatusV1Response => ({
  notices: { state: 'fresh', lastPublishedAt: '2026-12-14T01:30:00Z', runningSince: null },
  results: { state: 'fresh', lastPublishedAt: '2026-12-14T01:30:00Z', runningSince: null },
  visible: { openAuctionBuildId: build, roundSummaryBuildId: '1' },
  asOf
});

const initialRows: readonly DemoRow[] = Array.from({ length: 20 }, (_, index) => ({
  id: String(100 + index),
  school: `김해 학교 ${index + 1}`,
  order: (index + 1) * 10,
  area: '김해',
  arrivedAt: null
}));

const server = new DemoIntakeServer();
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let reloads = 0;

function Stage() {
  const [current, setCurrent] = useState(() => status('41', '2026-12-14T01:40:00Z'));
  useEffect(() => {
    window.liveIntake = {
      publish: (since, through, asOf, rows) => {
        server.publish(since, through, asOf, rows);
        setCurrent(status(through, asOf));
      },
      tooMany: (since, through, asOf) => {
        server.tooMany(since, asOf);
        setCurrent(status(through, asOf));
      },
      reloads: () => reloads,
      setNotices: (lane) => setCurrent((previous) => ({ ...previous, notices: lane }))
    };
  }, []);
  return (
    <QueryClientProvider client={client}>
      <LiveIntakeDemo
        server={server}
        status={current}
        initialRows={initialRows}
        onReload={() => {
          reloads += 1;
        }}
      />
    </QueryClientProvider>
  );
}

const root = document.getElementById('root');
if (root !== null) createRoot(root).render(<Stage />);
