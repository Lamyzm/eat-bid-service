/** @module 책임: 업체 찾기 화면을 조립한다. 주소의 조건을 들고, 목록을 읽는 동안·읽지 못함·아직 계산 전·읽음 가운데 하나를 그린다(#1676). */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQueryStates } from 'nuqs';

import { Icons } from '@/shared/ui/icons';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { Input } from '@/shared/ui/input';

import { useCallList } from '@/app/(admin)/admin/firms/_call-list/hooks/use-call-list';
import { FirmFind } from '../_find/components/firm-find';
import { useFirmList } from '../_find/hooks/use-firm-list';
import { useOccupiedPlaces } from '../_find/hooks/use-occupied-places';
import { usePhoneHolders } from '../_find/hooks/use-phone-holders';
import {
  firmListSearchParsers,
  withFirstRows,
  type FirmListChange
} from '../_utils/firm-list-search';
import { FirmsFrame } from '@/app/(admin)/admin/firms/_components/firms-frame';
import { FirmFindSkeleton } from './find-screen-skeleton';

const TITLE_ID = 'firms-title';

export function FindScreen() {
  // 뒤로 가기가 눌러 본 지역마다 멈추지 않게 지금 주소를 고쳐 쓴다.
  const [search, setSearch] = useQueryStates(firmListSearchParsers, {
    history: 'replace',
    scroll: false
  });
  const change = (next: FirmListChange) => void setSearch(withFirstRows(next));
  const state = useFirmList();
  const occupied = useOccupiedPlaces();
  const calls = useCallList();
  const phones = usePhoneHolders();
  const body = () => {
    // 고객이 있는 곳을 접을지, 어느 업체를 담았고 연락했는지 알기 전에 그리면 왼쪽 칸이 밀리고 목록이 한 번 바뀐다.
    // 전화번호 조건이 켜진 주소는 거를 목록을 알기 전에 그리지 않는다. 조건이 없으면 표시는 읽은 뒤에 붙는다.
    const waiting =
      occupied.reading || calls.kind === 'reading' || (search.phone && phones.reading);
    if (state.kind === 'reading' || (state.kind === 'ready' && waiting)) {
      return <FirmFindSkeleton />;
    }
    switch (state.kind) {
      case 'forbidden':
        return <EmptyState title={customerStateCopy('block.forbidden').title} />;
      case 'failed':
        return <ReadFailure subject='업체 목록' onRetry={state.retry} />;
      case 'uncounted':
        return (
          <EmptyState
            title='업체별 투찰과 낙찰을 아직 계산하지 않았어요'
            description='계산이 끝나면 지난 12달 동안 투찰한 업체가 여기에 나와요'
          />
        );
      case 'ready':
        return (
          <FirmFind
            response={state.response}
            period={state.period}
            occupied={occupied}
            calls={calls}
            phones={phones}
            search={search}
            onSearch={change}
          />
        );
    }
  };
  return (
    <FirmsFrame
      titleId={TITLE_ID}
      aside={
        <div className='relative w-64'>
          <Icons.search
            aria-hidden
            className='pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3'
          />
          <Input
            type='search'
            value={search.q}
            onChange={(event) => change({ q: event.target.value })}
            placeholder='상호명으로 검색'
            aria-label='상호명으로 검색'
            maxLength={60}
            autoComplete='off'
            spellCheck={false}
            className='h-11 ps-11 text-control'
          />
        </div>
      }
    >
      {body()}
    </FirmsFrame>
  );
}
