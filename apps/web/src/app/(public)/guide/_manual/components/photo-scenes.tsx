/**
 * @module 책임: 사진 위에서 움직이는 장면 넷(로그인, 사업자번호, 웹 스토어, 확인 창)의 모습을 그린다(#1633). 첫 모습은 테를 두른 사진 그대로다. 그 밖의
 * 조각은 숨어 있다가 `scene-scripts`가 차례로 보인다.
 */
import Image from 'next/image';

import { boxStyle } from '../utils/picture-box';
import {
  BUSINESS_BUTTON,
  BUSINESS_NUMBER,
  CONFIRM_BUTTON,
  LOGIN_BUTTON,
  LOGIN_GOING,
  SCENE_SIZES,
  STORE_BUTTON,
  STORE_PHOTO
} from '../utils/scene-places';
import { PictureMark } from './picture-mark';

/** 뜻은 그림 틀의 이름이 한 번에 말하므로 사진마다 따로 읽어 주지 않는다. */
function Picture({
  src,
  size: [width, height],
  first = false
}: {
  readonly src: string;
  readonly size: readonly [width: number, height: number];
  /** 화면을 열자마자 보이는 사진이다. */
  readonly first?: boolean;
}) {
  return (
    <Image
      src={src}
      alt=''
      width={width}
      height={height}
      unoptimized
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : 'auto'}
    />
  );
}

function PressedButton({ at }: { readonly at: Parameters<typeof boxStyle>[0] }) {
  return <i data-slot='scene-pressed' data-part='pressed' style={boxStyle(at)} />;
}

export function LoginScene() {
  return (
    <div data-slot='scene-page'>
      <Picture src='/guide/login.webp' size={SCENE_SIZES.login} first />
      <span data-slot='scene-patch' data-part='going' style={boxStyle(LOGIN_GOING)}>
        <Picture src='/guide/login-going.webp' size={[1038, 180]} />
      </span>
      <PressedButton at={LOGIN_BUTTON} />
      <PictureMark at={LOGIN_BUTTON} />
    </div>
  );
}

export function BusinessScene() {
  return (
    <div data-slot='scene-page'>
      <Picture src='/guide/business.webp' size={SCENE_SIZES.business} />
      <span data-slot='scene-patch' data-part='typed' style={boxStyle(BUSINESS_NUMBER)}>
        <span data-slot='scene-typed' data-part='typed-strip'>
          <Picture src='/guide/business-typed.webp' size={[1014, 2112]} />
        </span>
      </span>
      <PressedButton at={BUSINESS_BUTTON} />
      <PictureMark at={BUSINESS_BUTTON} />
    </div>
  );
}

export function StoreScene() {
  return (
    <>
      <div data-slot='scene-page'>
        <Picture src='/guide/store.webp' size={STORE_PHOTO} />
        <PressedButton at={STORE_BUTTON} />
        <PictureMark at={STORE_BUTTON} />
      </div>
      <div data-slot='scene-window' data-part='window'>
        <Picture src='/guide/confirm.webp' size={SCENE_SIZES.confirm} />
      </div>
    </>
  );
}

export function ConfirmScene() {
  return (
    <div data-slot='scene-page'>
      <Picture src='/guide/confirm.webp' size={SCENE_SIZES.confirm} />
      <PressedButton at={CONFIRM_BUTTON} />
      <PictureMark at={CONFIRM_BUTTON} />
    </div>
  );
}
