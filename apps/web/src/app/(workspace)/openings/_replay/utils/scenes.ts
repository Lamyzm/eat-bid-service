/** @module 책임: 한 공고와 한 크기에서 장면마다 이름표와 `낙찰 근처` 칸의 자리를 한 번만 셈해 붙들어 둔다. 재생하는 동안 이름표가 자리를 옮기지 않게 한다. */
import { heightIn } from './frame';
import { WHOLE, type Geometry } from './geometry';
import { labelsOf, type LabelInput, type LabelScene, type SceneLabels } from './labels';
import { nearPanelOf, type NearPanel } from './near-panel';

export interface Scenes {
  readonly labelsIn: (scene: LabelScene) => SceneLabels;
  readonly near: NearPanel | null;
}

export function scenesOf(input: Omit<LabelInput, 'scene'>): Scenes {
  const { replay, geometry } = input;
  const kept = new Map<LabelScene, SceneLabels>();
  return {
    labelsIn: (scene) => {
      const known = kept.get(scene) ?? labelsOf({ ...input, scene });
      kept.set(scene, known);
      return known;
    },
    near: nearOf(replay, geometry)
  };
}

function nearOf(replay: LabelInput['replay'], geometry: Geometry): NearPanel | null {
  const { near, plot, unit } = geometry;
  if (near === null) return null;
  return nearPanelOf(replay, {
    ...near,
    unit,
    heightOf: (percent) => heightIn(geometry, replay.floor.axis, WHOLE, percent),
    bounds: { top: plot.y - 20 * unit, bottom: plot.y + plot.height + 16 * unit }
  });
}
