/**
 * 홈 전국 칸 시험의 상황이다. 새 홈 계정 쿠키(`fixture-home-<사업장 수>-<장면>`)의 꼬리 낱말이 고르고, 꼬리가 없으면 홈 장면을 따른다(오늘 개찰이 없는
 * 장면이면 전국도 쉬는 날이다). 예: `fixture-home-3-usual-late`.
 */
import { homeAccountOf, type HomeAccount } from '../home/account';

/**
 * - `late` 두 갈래가 10:30에서 멈춤, `stalled` 어제 18:30에서 멈춰 오늘 줄이 없고 목록은 어제 것임
 * - `holiday` 오늘 개찰도 새 공고도 없어 목록은 어제 것이고 다음 개찰은 내일, `blank` 2주 안에 잡힌 개찰도 7일 안에 들어온 소식도 없음
 * - `unplaced` 오늘 개찰 가운데 지역을 읽지 못한 공고가 섞임
 * - `cut` 전국 읽기가 모두 끊김, `live` 표지를 읽을 때마다 새 결과가 셋씩 붙음
 */
export const NATIONAL_SCENES = [
  'usual',
  'late',
  'stalled',
  'holiday',
  'blank',
  'unplaced',
  'cut',
  'live'
] as const;
export type NationalScene = (typeof NATIONAL_SCENES)[number];

/** 수집이 멈춘 상황에서 화면이 반영한 마지막 수집 시각이다. 전국 칸과 내 칸이 같은 시각까지 읽는다. */
export const COLLECTED_THROUGH: Partial<Record<NationalScene, string>> = {
  late: '2026-12-23T01:30:00Z',
  stalled: '2026-12-22T09:30:00Z'
};

/** 수집이 멈추지 않은 상황에서 화면이 반영한 마지막 수집 시각이다. */
export const USUAL_THROUGH = '2026-12-23T02:21:00Z';

export interface NationalAccount {
  /** `live`에서 새 결과의 수를 나누는 열쇠다. */
  readonly key: string;
  readonly scene: NationalScene;
  readonly slow: boolean;
}

export function nationalSceneOf({ key, scene: homeScene }: HomeAccount): NationalScene {
  const words = key.split('-');
  return (
    NATIONAL_SCENES.find((scene) => words.includes(scene) && scene !== 'usual') ??
    (homeScene === 'tomorrow' ? 'holiday' : 'usual')
  );
}

export function nationalAccountOf(request: Request): NationalAccount | undefined {
  const home = homeAccountOf(request);
  if (home === undefined) return undefined;
  return { key: home.key, scene: nationalSceneOf(home), slow: home.scene === 'slow' };
}
