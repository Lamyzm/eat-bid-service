/** @module 책임: 설명서의 한 번호 — 큰 번호, 누를 것, 설명 한 줄, 그림 — 을 그린다(#1633). 그림이 움직이는지 사진인지에 맞는 부품을 고른다. */
import type { ReactNode } from 'react';

import { MANUAL_PHOTOS } from '../utils/manual-photos';
import type { ManualStep as ManualStepData, SceneName } from '../utils/manual-steps';
import { DoorScene, FillScene } from './eat-scenes';
import { ManualPhoto } from './manual-photo';
import { ManualScene } from './manual-scene';
import { ManualWords } from './manual-words';
import { BusinessScene, ConfirmScene, LoginScene, StoreScene } from './photo-scenes';
import { PhotoOpener } from './photo-viewer';

const SCENES: Readonly<Record<SceneName, () => ReactNode>> = {
  login: LoginScene,
  business: BusinessScene,
  store: StoreScene,
  confirm: ConfirmScene,
  door: DoorScene,
  fill: FillScene
};

function StepPicture({ step }: { readonly step: ManualStepData }) {
  if ('scene' in step) {
    const Scene = SCENES[step.scene];
    return (
      <ManualScene name={step.scene} no={step.no} alt={step.alt}>
        <Scene />
      </ManualScene>
    );
  }
  return (
    <PhotoOpener no={step.no}>
      <ManualPhoto photo={MANUAL_PHOTOS[step.photo]} alt={step.alt} />
    </PhotoOpener>
  );
}

export function ManualStep({
  step,
  wide
}: {
  readonly step: ManualStepData;
  /** 두 칸으로 선 넓은 창에서 혼자 남은 마지막 장이다. 글과 그림을 옆으로 나눠 빈 칸을 남기지 않는다. */
  readonly wide: boolean;
}) {
  return (
    <article
      id={`${step.no}`}
      data-slot='manual-step'
      data-step={step.no}
      data-wide={wide ? '' : undefined}
    >
      <div data-slot='manual-step-head'>
        <span data-slot='manual-no'>{step.no}</span>
        <h4>
          <ManualWords text={step.title} />
        </h4>
      </div>
      <p>
        <ManualWords text={step.text} />
      </p>
      <StepPicture step={step} />
    </article>
  );
}
