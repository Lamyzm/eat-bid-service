/** @module 책임: 첫 화면의 값 열 위에 사업장 이름을 단추로 세운다. 누르면 같은 자리에 그 사업장의 공고만 마감 차례로 선다. 이름은 목록을 내려도 남는다. */
'use client';

import { Button } from '@/shared/ui/button';
import { useBoard } from '@/shared/ui/expand-board/expand-board';

import { useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { FIRM_SEARCH_KEY } from '../utils/firm-address';
import { VALUE_TILE } from '../utils/tile';
import { FirmFull } from './value-tile';
import './firm-names.css';

export function FirmNames() {
  const { open } = useBoard();
  return (
    <div data-slot='firm-names' role='group' aria-label='사업장별로 보기'>
      {useShownBusinesses().map(({ businessId, name, shortName }) => (
        <Button
          key={businessId}
          variant='neutral'
          interaction='quiet'
          data-firm={businessId}
          title={name}
          aria-label={`${shortName} 공고만 보기`}
          onPointerEnter={FirmFull.preload}
          onFocus={FirmFull.preload}
          onClick={() => open(VALUE_TILE.id, { [FIRM_SEARCH_KEY]: businessId })}
        >
          {shortName}
        </Button>
      ))}
    </div>
  );
}
