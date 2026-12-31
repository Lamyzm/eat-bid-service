/** @module 책임: 사업장이 없는 계정의 시계 칸이다. 위에서 사업자번호를 받고, 아래에는 오늘 전국 개찰을 보인다. */
import type { ReactNode } from 'react';

import { TileActions, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BusinessForm } from './business-form';
import './day-dial.css';

export function RegisterFace({
  openings
}: {
  /** 오늘 전국 개찰 수다. 전국 현황판의 읽기라 화면(`page.tsx`)이 준다. */
  readonly openings: ReactNode;
}) {
  return (
    <>
      <TileNumber asideOnly size='name'>
        사업장 추가
      </TileNumber>
      <TileFigure>
        <div data-slot='register-face'>
          <p data-slot='register-lead'>사업자번호를 넣으면 지난 결과를 볼 수 있어요</p>
          <TileActions layout='form'>
            <BusinessForm />
          </TileActions>
          {openings}
        </div>
      </TileFigure>
    </>
  );
}
