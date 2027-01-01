/** @module 책임: 고른 지역에 공고가 없을 때, 같은 조건의 공고가 있는 다른 지역을 막대로 세운다. 누르면 그 지역을 더해 본다. */
'use client';

import type { CSSProperties } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { areaToggle } from '@/app/(workspace)/work/_utils/notice-change';
import { focusNoticesHeading } from '@/app/(workspace)/work/_utils/notices-heading';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { otherAreas } from '../utils/present-other-areas';
import './other-areas.css';

export function OtherAreas() {
  const state = useNoticeSummary();
  return (
    <aside data-slot='other-areas' aria-label='공고가 있는 다른 지역'>
      <ReadFace state={state}>{(summary) => <Places summary={summary} />}</ReadFace>
    </aside>
  );
}

function Places({ summary }: { readonly summary: NoticeSummary }) {
  const { change } = useNoticeSearch();
  const { title, places } = otherAreas(summary);
  const most = places[0]?.count ?? 1;
  if (places.length === 0)
    return (
      <section>
        <p>
          {summary.areas.kind === 'nationwide' ? '전국 어디에도 없어요' : '다른 지역에도 없어요'}
        </p>
      </section>
    );
  return (
    <section>
      <h3>{title}</h3>
      <ol>
        {places.map(({ area, name, count }) => (
          <li key={area.id}>
            <Button
              variant='ghost'
              aria-label={`${name} ${formatCount(count)} 보기`}
              onClick={() => {
                focusNoticesHeading();
                change(areaToggle(summary, area));
              }}
            >
              <span>{name}</span>
              <i style={{ '--ratio': count / most } as CSSProperties} />
              <b>{formatCount(count)}</b>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}
