/** @module 책임: 사업장 칸을 판에 놓는다 — 접은 모습과 사업장이 없을 때의 폼, 펼친 내용 미리 받기, 확장이 넘긴 번호, 방금 등록하거나 삭제했다는 알림. */
'use client';

import { useEffect, useState } from 'react';

import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import { TileActions } from '@/shared/ui/expand-board/tile-face';

import { ReadFace } from '@/app/(workspace)/account/_components/read-face';
import { useBusinessRows } from '../hooks/use-business-rows';
import { useLinkedNumber } from '../hooks/use-linked-number';
import { doneText, type BusinessChange } from '../utils/business-change';
import { BUSINESS_TILE } from '../utils/tile';
import { ApplicationLink } from './application-link';
import { BusinessFace } from './business-face';
import { RegisterForm } from './register-form';

const BusinessFull = lazyFull(() => import('./business-full'));

export function BusinessTile() {
  const state = useBusinessRows();
  const { linked, clearLinked } = useLinkedNumber();
  // 등록하면 폼이 표로 바뀌고, 칸을 접었다 펴도 알림이 남아야 해서 칸이 든다.
  const [change, setChange] = useState<BusinessChange | null>(null);
  const notice = doneText(change);
  const announce = (next: BusinessChange | null) => {
    if (next?.kind === 'registered') clearLinked();
    setChange(next);
  };
  // 다른 화면으로 갔다 돌아오면 이 화면이 그대로 되살아난다. 지난 알림이 남아 초점을 가져가지 않게 떠날 때 비운다.
  useEffect(() => () => setChange(null), []);
  return (
    <LazyTile {...BUSINESS_TILE} full={BusinessFull} fullProps={{ linked, change, announce }}>
      <p role='status' className='sr-only'>
        {notice}
      </p>
      <ReadFace state={state}>
        {({ rows }) =>
          rows.length === 0 ? (
            <TileActions layout='form'>
              <p className='text-title font-extrabold text-balance'>
                사업자번호를 넣으면 지난 결과를 볼 수 있어요
              </p>
              <RegisterForm key={linked.turn} initialNumber={linked.number} announce={announce} />
            </TileActions>
          ) : (
            <BusinessFace
              rows={rows}
              notice={notice}
              action={
                change?.kind === 'registered' ? (
                  <TileActions>
                    <ApplicationLink />
                  </TileActions>
                ) : null
              }
            />
          )
        }
      </ReadFace>
    </LazyTile>
  );
}
