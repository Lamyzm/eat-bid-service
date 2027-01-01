import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import { MANUAL_PARTS } from '../utils/manual-steps';
import { SCENE_SCRIPTS } from '../utils/scene-scripts';
import { ManualStep } from './manual-step';
import { PhotoViewer } from './photo-viewer';
import { SceneTurns } from './scene-turns';

const STEPS = MANUAL_PARTS.flatMap(({ sections }) => sections.flatMap(({ steps }) => steps));
const markupOf = (step: (typeof STEPS)[number]) =>
  renderToStaticMarkup(
    <SceneTurns>
      <PhotoViewer photos={[]}>
        <ManualStep step={step} wide={false} />
      </PhotoViewer>
    </SceneTurns>
  );

describe('설명서의 한 번호', () => {
  it('장면이 움직이는 조각은 그 그림에 모두 그려져 있다', () => {
    for (const step of STEPS) {
      if (!('scene' in step)) continue;
      const markup = markupOf(step);
      for (const { part } of SCENE_SCRIPTS[step.scene].tracks)
        expect([step.scene, part, markup.includes(`data-part="${part}"`)]).toEqual([
          step.scene,
          part,
          true
        ]);
    }
  });

  it('움직이는 그림에는 재생 단추가, 사진에는 크게 보기가 번호와 함께 이름 붙어 있다', () => {
    for (const step of STEPS) {
      const name = 'scene' in step ? `${step.no}번 그림 움직이기` : `${step.no}번 사진 크게 보기`;
      expect([step.no, markupOf(step).includes(`aria-label="${name}"`)]).toEqual([step.no, true]);
    }
  });

  it('그림을 보지 못해도 무엇이 나오는지 읽을 글이 있다', () => {
    for (const step of STEPS) expect(markupOf(step)).toContain(step.alt);
  });
});
