/**
 * @module 책임: 크롬 확장 설치 안내의 자료(단계 글·사진·누를 곳 좌표와 엣지·좁은 창에서 달라지는 부분)와 확장이 지키는 일 세 문장을
 * 소유한다. 그리는 부품과 나눠 두어 `확장 설치` 화면과 도움말이 같은 자료를 쓴다(#1595·#1596).
 *
 * 사진은 실제 크롬·엣지 화면이다. 브라우저나 스토어의 화면이 바뀌면 `public/extension-guide`의 사진과 여기의 좌표를 함께 바꾼다.
 */

/** 사진 원본 픽셀의 `[왼쪽, 위, 너비, 높이]`다. */
export type PhotoArea = readonly [number, number, number, number];

export interface InstallPhoto {
  /** `public/` 아래 주소다. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  /** 누를 곳이다. */
  readonly mark: PhotoArea;
  /** 누를 곳에 앞서 누르는 작은 자리다. 압정이 없는 목록의 점 세 개만 쓴다. */
  readonly also?: PhotoArea;
  /** 사진에서 보일 부분이다. 없으면 전부 보인다. */
  readonly crop?: PhotoArea;
  /** 누를 곳을 그 자리에서 몇 배로 키워 보일지다. 없으면 키우지 않는다. */
  readonly lens?: number;
}

/** 단계마다 큰 창 그림에서 짚을 자리의 이름이다. */
export type InstallPlace = 'check' | 'puzzle' | 'pin';

/** 한 단계에서 브라우저와 창 폭에 따라 바뀔 수 있는 것이다. */
interface StepScene {
  readonly title: string;
  /** 해요체 문장이다. `**…**`는 화면에 보이는 단추 이름이다. */
  readonly text: string;
  /** 마지막 단계만 사진 대신 공고 화면 그림을 그린다. */
  readonly photo: InstallPhoto | null;
}

export interface InstallStep extends StepScene {
  readonly place?: InstallPlace;
  /** 엣지에서 다른 부분이다. */
  readonly edge?: Partial<StepScene>;
  /** 한 단계씩 보이는 좁은 창에서 다른 부분이다. */
  readonly narrow?: Partial<StepScene>;
}

export const EXTENSION_PROMISES = [
  'eaT 비밀번호는 받지 않아요',
  '입찰금액 칸은 사장님이 단추를 누를 때만 채워요',
  '제출은 사장님이 eaT에서 직접 해요'
] as const;

function photo(
  name: string,
  [width, height]: readonly [number, number],
  alt: string,
  mark: PhotoArea,
  more: Pick<InstallPhoto, 'also' | 'crop' | 'lens'> = {}
): InstallPhoto {
  return { src: `/extension-guide/${name}.webp`, width, height, alt, mark, ...more };
}

const CHECK_ALT = '주소창 옆의 파란 e 단추';
const PUZZLE_ALT = '주소창 오른쪽의 퍼즐 모양 단추';
const PIN_ALT = '확장 목록의 eatbid 옆 압정 단추';

/** 창 그림이 짚는 자리의 대체 글이다. 사진과 같은 말을 쓴다. */
export const PLACE_ALT: Readonly<Record<InstallPlace, string>> = {
  check: CHECK_ALT,
  puzzle: PUZZLE_ALT,
  pin: PIN_ALT
};

const STORE = photo(
  'store',
  [1350, 412],
  '크롬 웹 스토어의 Chrome에 추가 단추',
  [1044, 332, 214, 60],
  { lens: 1.7 }
);
// 창 가장자리 밖의 배경 2px를 잘라 낸다.
const CONFIRM = photo(
  'confirm',
  [675, 297],
  '추가할지 묻는 창의 확장 프로그램 추가 단추',
  [318, 210, 219, 57],
  { crop: [2, 2, 671, 293] }
);
const PIN = photo('pin', [1500, 879], PIN_ALT, [813, 588, 132, 132]);

/** 단계 수가 바뀌면 화면의 장도 함께 바뀌어야 하므로 여섯 칸으로 적는다. */
type SixSteps = readonly [
  InstallStep,
  InstallStep,
  InstallStep,
  InstallStep,
  InstallStep,
  InstallStep
];

export const INSTALL_STEPS: SixSteps = [
  {
    title: 'Chrome에 추가를 눌러요',
    text: '새로 열린 화면 오른쪽에 있어요.',
    photo: STORE,
    edge: { text: '화면 위쪽에서 **다른 스토어의 확장 허용**을 먼저 눌러요.' },
    narrow: {
      text: 'PC에서 **크롬에 추가**를 누르면 열리는 탭에 있어요.',
      photo: { ...STORE, crop: [560, 50, 790, 362], lens: 1.4 }
    }
  },
  {
    title: '확장 프로그램 추가를 눌러요',
    text: '파란 단추는 **취소**예요. 왼쪽 단추를 눌러요.',
    photo: CONFIRM,
    edge: {
      title: '확장 추가를 눌러요',
      text: '사진은 크롬 화면이라 단추 이름이 달라요.'
    }
  },
  {
    title: '주소창 옆에서 파란\u00a0e\u00a0단추를 찾아요',
    text: '찾았으면 **보여요**, 못\u00a0찾았으면 **안\u00a0보여요**를 눌러요.',
    photo: photo('check', [900, 528], CHECK_ALT, [426, 135, 102, 102]),
    place: 'check',
    edge: { photo: photo('edge-check', [900, 528], CHECK_ALT, [147, 129, 96, 96]) },
    narrow: {
      title: '파란\u00a0e\u00a0단추를 찾아요',
      text: '주소창 옆에서 찾았으면 **보여요**, 못\u00a0찾았으면 **안\u00a0보여요**를 눌러요.'
    }
  },
  {
    title: '퍼즐 모양 단추를 눌러요',
    text: '주소창 오른쪽에 있어요.',
    photo: photo('puzzle', [900, 528], PUZZLE_ALT, [534, 135, 102, 102]),
    place: 'puzzle',
    edge: { photo: photo('edge-puzzle', [900, 528], PUZZLE_ALT, [255, 129, 96, 96]) }
  },
  {
    title: 'eatbid 옆 압정을 눌러요',
    text: '퍼즐 단추를 누르면 나오는 목록에 있어요.',
    photo: PIN,
    place: 'pin',
    edge: {
      photo: photo('edge-pin', [1680, 987], PIN_ALT, [891, 576, 72, 72], {
        crop: [0, 0, 1400, 822]
      })
    },
    narrow: { photo: { ...PIN, crop: [180, 290, 1000, 587] } }
  },
  {
    title: 'eaT 공고에서 eatbid\u00a0열기를 눌러요',
    text: 'eaT에 로그인하고 투찰할 공고의 상세 화면을 열면 오른쪽에 이 단추가 있어요.',
    photo: null,
    narrow: { title: 'eatbid\u00a0열기를 눌러요' }
  }
];

/** 확장 목록에 압정이 없는 크롬이 고정하는 길이다. 엣지 목록에는 늘 압정이 있어 보이지 않는다. */
export const PIN_FALLBACK = {
  lead: '압정이 없으면',
  text: '점 세 개를 누르고 **툴바에 고정**을 눌러요.',
  photo: photo(
    'dots',
    [1364, 712],
    '압정이 없는 목록에서 점 세 개를 누르면 나오는 툴바에 고정',
    [487, 609, 762, 84],
    { also: [1165, 51, 84, 84] }
  ),
  narrowCrop: [440, 0, 860, 712] as PhotoArea
} as const;

export const OPEN_PANEL_COPY = {
  login: '누르면 옆에 패널이 열려요. **eatbid 로그인**이 보이면 눌러서 로그인해요.',
  promise: '입찰금액 칸은 패널의 단추를 눌러야 채워져요. 제출은 eaT에서 직접 해요.',
  picture: 'eaT 공고 상세 오른쪽에 eatbid 열기 단추가 있는 예시 화면'
} as const;

/** 지금 브라우저와 창 폭에서 보일 단계다. 브라우저가 다르면 누를 글자가 달라지므로 엣지의 글이 좁은 창의 글보다 먼저다. */
export function installScene(
  step: InstallStep,
  { edge, narrow }: { readonly edge: boolean; readonly narrow: boolean }
): StepScene {
  const { title, text, photo: picture } = step;
  return {
    title,
    text,
    photo: picture,
    ...(narrow ? step.narrow : undefined),
    ...(edge ? step.edge : undefined)
  };
}
