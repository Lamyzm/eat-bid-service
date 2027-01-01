/**
 * @module 책임: 설치 단계 하나의 글과 사진을 그린다. 넓은 창과 좁은 창에서 다른 글·사진은 둘 다 그려 두고 CSS가 하나만 보여, 창 폭을 JS로 재지
 * 않는다(#1596).
 */
import {
  installScene,
  PIN_FALLBACK,
  type InstallPhoto as InstallPhotoData,
  type InstallStep
} from '../utils/install-steps';

import { InstallPhoto, type PhotoTurn } from './install-photo';
import { StepSentence } from './step-sentence';

/** 두 창에서 같은 글이면 한 번만 그린다. */
function Fitted({ wide, narrow }: { readonly wide: string; readonly narrow: string }) {
  if (wide === narrow) return <StepSentence text={wide} />;
  return (
    <>
      <span className='max-lg:hidden'>
        <StepSentence text={wide} />
      </span>
      <span className='lg:hidden'>
        <StepSentence text={narrow} />
      </span>
    </>
  );
}

function FittedPhoto({
  wide,
  narrow,
  turn
}: {
  readonly wide: InstallPhotoData;
  readonly narrow: InstallPhotoData;
  readonly turn: PhotoTurn;
}) {
  return (
    <div data-slot='photo-room'>
      {wide === narrow ? (
        <InstallPhoto photo={wide} turn={turn} />
      ) : (
        <>
          <InstallPhoto photo={wide} turn={turn} className='max-lg:hidden' />
          <InstallPhoto photo={narrow} turn={turn} className='lg:hidden' />
        </>
      )}
    </div>
  );
}

/** 단계의 제목과 한 문장이다. */
export function StepWords({
  step,
  index,
  edge
}: {
  readonly step: InstallStep;
  readonly index: number;
  readonly edge: boolean;
}) {
  const wide = installScene(step, { edge, narrow: false });
  const narrow = installScene(step, { edge, narrow: true });
  return (
    <>
      <h2 data-slot='step-title'>
        {/* 좁은 창에서는 위의 번호 줄이 몇째 단계인지 말하므로 숨긴다. */}
        <span data-slot='step-number'>{index + 1}</span>
        <span>
          <Fitted wide={wide.title} narrow={narrow.title} />
        </span>
      </h2>
      <p data-slot='step-text'>
        <Fitted wide={wide.text} narrow={narrow.text} />
      </p>
    </>
  );
}

export function StepPhoto({
  step,
  edge,
  turn
}: {
  readonly step: InstallStep;
  readonly edge: boolean;
  readonly turn: PhotoTurn;
}) {
  const wide = installScene(step, { edge, narrow: false }).photo;
  const narrow = installScene(step, { edge, narrow: true }).photo;
  if (wide === null || narrow === null) return null;
  return <FittedPhoto wide={wide} narrow={narrow} turn={turn} />;
}

const DOTS_NARROW: InstallPhotoData = { ...PIN_FALLBACK.photo, crop: PIN_FALLBACK.narrowCrop };

/** 압정이 없는 목록을 보는 사람의 길이다. 압정이 먼저라 큰 사진보다 작게 둔다. */
export function PinFallback({ turn }: { readonly turn: PhotoTurn }) {
  return (
    <aside data-slot='pin-fallback'>
      <p>{PIN_FALLBACK.lead}</p>
      <FittedPhoto wide={PIN_FALLBACK.photo} narrow={DOTS_NARROW} turn={turn} />
      <p>
        <StepSentence text={PIN_FALLBACK.text} />
      </p>
    </aside>
  );
}
