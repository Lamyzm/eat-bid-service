/**
 * @module 책임: eaT 공고 상세 옆에서 eatbid를 여는 장면과 금액을 칸에 넣는 장면의 모습을 그린다(#1633). 패널은 설치 안내의 그림 부품을 그대로 쓰고,
 * `eatbid 열기` 단추는 확장(`panel-door-view.ts`)이 eaT 화면에 그리는 모양과 비율을 따른다.
 *
 * eaT 화면은 실제와 똑같지 않은 예시라 그림 안에 `예시 화면`이라고 적는다. 입찰 단추는 그리지 않는다.
 */
import {
  PanelBar,
  PanelNotice,
  ValueSlab
} from '@/entities/extension-support/components/panel-picture';

import { boxStyle } from '../utils/picture-box';
import { DOOR_BUTTON, EAT_FIELD, FILL_BUTTON } from '../utils/scene-places';
import { PictureMark } from './picture-mark';

import './eat-scenes.css';

/** 공고 상세다. `filled`를 켜면 입찰금액 칸에 들어갈 금액도 그려 두고, 움직임이 그것을 보인다. */
function NoticePage({ filled = false }: { readonly filled?: boolean }) {
  return (
    <div data-slot='figure-detail'>
      <div data-slot='figure-heading'>
        공고 상세<small>예시 화면</small>
      </div>
      <div data-slot='figure-rows'>
        <span>기관</span>
        <span>예시중학교</span>
        <span>기초금액</span>
        <span>3,960,000원</span>
        <span>입찰금액</span>
        <span>
          <i data-slot='figure-field'>{filled ? <b data-part='filled'>3,503,135</b> : null}</i>원
        </span>
      </div>
      <i data-slot='figure-line' />
      <i data-slot='figure-line' />
    </div>
  );
}

function EatbidPanel() {
  return (
    <div data-slot='figure-side'>
      <PanelBar />
      <PanelNotice />
      <ValueSlab />
    </div>
  );
}

function DoorButton() {
  return (
    <span data-slot='scene-door' data-part='door' style={boxStyle(DOOR_BUTTON)}>
      <i data-slot='scene-door-close'>
        <svg viewBox='0 0 12 12'>
          <path d='M2.5 2.5l7 7M9.5 2.5l-7 7' />
        </svg>
      </i>
      <svg viewBox='0 0 96 96' data-slot='scene-door-mark'>
        <rect width='96' height='96' rx='22' />
        <path d='M27 49 H69 A21 21 0 1 0 62.85 63.85' />
      </svg>
      <span>eatbid</span>
      <span>열기</span>
    </span>
  );
}

export function DoorScene() {
  return (
    <div data-slot='scene-world' data-part='world'>
      <div>
        <NoticePage />
        <DoorButton />
        <i data-slot='scene-pressed' data-part='pressed' style={boxStyle(DOOR_BUTTON)} />
        <PictureMark at={DOOR_BUTTON} part='ring' />
      </div>
      <div>
        <EatbidPanel />
      </div>
    </div>
  );
}

export function FillScene() {
  return (
    <div data-slot='scene-world' data-part='world' data-from='panel'>
      <div>
        <NoticePage filled />
        <i data-slot='scene-done' data-part='done' style={boxStyle(EAT_FIELD)} />
      </div>
      <div>
        <EatbidPanel />
        <i data-slot='scene-pressed' data-part='pressed' style={boxStyle(FILL_BUTTON)} />
        <PictureMark at={FILL_BUTTON} />
      </div>
    </div>
  );
}
