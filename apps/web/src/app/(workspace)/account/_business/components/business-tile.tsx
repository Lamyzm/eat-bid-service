/** @module 책임: 사업장 칸을 판에 놓는다 — 접은 모습과 사업장이 없을 때의 폼, 펼친 내용 미리 받기, 확장이 넘긴 번호, 방금 등록했다는 알림. */
'use client';

import { useState } from 'react';

import { businessNumberDisplay } from '@/shared/lib/business-number-display';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { LazyTile } from '@/shared/ui/expand-board/lazy-tile';
import { TileActions } from '@/shared/ui/expand-board/tile-face';

import { ReadFace } from '@/app/(workspace)/account/_components/read-face';
import { useBusinessRows } from '../hooks/use-business-rows';
import { useLinkedNumber } from '../hooks/use-linked-number';
import { BUSINESS_TILE } from '../utils/tile';
import { BusinessFace } from './business-face';
import { RegisterForm } from './register-form';

const BusinessFull = lazyFull(() => import('./business-full'));

export function BusinessTile() {
  const state = useBusinessRows();
  const linkedNumber = useLinkedNumber() ?? '';
  // 등록하면 폼이 표로 바뀌고, 칸을 접었다 펴도 알림이 남아야 해서 칸이 든다.
  const [notice, setNotice] = useState<string | null>(null);
  const onRegistered = (businessNumber: string) =>
    setNotice(`${businessNumberDisplay(businessNumber)} 사업장을 등록했어요`);
  return (
    <LazyTile
      {...BUSINESS_TILE}
      full={BusinessFull}
      fullProps={{ linkedNumber, notice, onRegistered }}
    >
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
              <RegisterForm
                key={linkedNumber}
                initialNumber={linkedNumber}
                onRegistered={onRegistered}
              />
            </TileActions>
          ) : (
            <BusinessFace rows={rows} notice={notice} />
          )
        }
      </ReadFace>
    </LazyTile>
  );
}
