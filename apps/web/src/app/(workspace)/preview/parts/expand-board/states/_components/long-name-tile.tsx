/** @module 책임: 제목·이름·설명이 모두 긴 칸의 표본을 그린다. 접힌 칸은 말줄임하고, 펼치면 왼쪽 설명이 이름을 다 보인다. */
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';
import { SampleFrame } from './sample-frame';

const LONGEST = '농업회사법인 주식회사 푸른들녘친환경급식유통센터';
const NAMES = [
  LONGEST,
  '주식회사 대한민국신선농수산물종합유통',
  '경상남도 김해시 학교급식지원센터 협력 업체'
] as const;

export function LongNameTile() {
  return (
    <SampleFrame
      id='long-name'
      title={`${LONGEST} 최근 한 달 낙찰`}
      fullTitle='최근 한 달 낙찰'
      tone='amber'
      firm={LONGEST}
    >
      <TileNumber size='name'>{LONGEST}</TileNumber>
      <TileCaption>학교 이름과 업체 이름이 모두 길어 설명이 두 줄로 넘어가는 경우</TileCaption>
      <TileFigure>
        <TileList>
          {NAMES.map((name, index) => (
            <BarRow
              key={name}
              label={name}
              value={`${1234 - index * 200}건`}
              ratio={1 - index * 0.2}
            />
          ))}
        </TileList>
      </TileFigure>
    </SampleFrame>
  );
}
