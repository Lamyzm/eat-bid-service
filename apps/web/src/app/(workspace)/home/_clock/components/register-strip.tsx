/** @module 책임: 사업장이 없는 계정의 시계 칸이다. 왼쪽에서 사업자번호를 받고, 오른쪽에는 오늘 전국 개찰을 보인다. */
import type { ReactNode } from 'react';

import { TileActions, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { REGISTER_TITLE } from '../utils/tile';
import { BusinessForm } from './business-form';
import './day-strip.css';

export function RegisterStrip({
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
        <div data-slot='day-strip' data-register>
          <div data-slot='strip-register'>
            <p data-slot='strip-title' aria-hidden>
              {REGISTER_TITLE}
            </p>
            <p data-slot='strip-lead'>사업자번호를 넣으면 지난 결과를 볼 수 있어요</p>
            <TileActions layout='form'>
              <BusinessForm />
            </TileActions>
          </div>
          {openings}
        </div>
      </TileFigure>
    </>
  );
}
