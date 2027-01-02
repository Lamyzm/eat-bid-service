/**
 * @module 책임: 사용 설명서의 차례와 글을 소유한다(#1633). 사진 번호는 이 배열의 차례에서 나온다. 한 장을 더하거나 빼면 뒤 번호가 함께 바뀐다.
 *
 * 번호 하나에는 누르는 일 하나만 적는다. 1~6번은 누르는 모습을 움직이는 그림으로, 그 뒤는 사진으로 보인다. 글 속의 `**이름**`은 화면에 보이는 단추
 * 이름이고, `{이름}`은 그 그림의 번호로 바뀐다.
 */
import type { ManualPhotoName } from './manual-photos';

/** 움직이는 그림의 이름이다. 움직임은 `scene-scripts.ts`, 모습은 `eat-scenes`와 `photo-scenes`가 갖는다. */
export type SceneName = 'login' | 'business' | 'store' | 'confirm' | 'door' | 'fill';

interface StepCopy {
  readonly title: string;
  readonly text: string;
  /** 그림을 못 보는 사람에게 읽어 줄 글이다. */
  readonly alt: string;
}
type StepPicture = { readonly scene: SceneName } | { readonly photo: ManualPhotoName };
type StepSource = StepCopy & StepPicture;

interface SectionOf<Step> {
  readonly name: string;
  readonly tone: 'sky' | 'teal' | 'amber' | 'grey';
  readonly steps: readonly Step[];
}
interface PartOf<Step> {
  readonly name: string;
  readonly note: string;
  readonly sections: readonly SectionOf<Step>[];
}

export type ManualStep = StepSource & { readonly no: number };
export type ManualSection = SectionOf<ManualStep>;
export type ManualPart = PartOf<ManualStep>;

const SOURCE: readonly PartOf<StepSource>[] = [
  {
    name: '처음 하는 날',
    note: 'PC에서 해요',
    sections: [
      {
        name: '로그인과 사업자번호',
        tone: 'sky',
        steps: [
          {
            scene: 'login',
            title: '**Google로 로그인**을 눌러요',
            text: '크롬에서 eatbid.net을 열고 먼저 **로그인**을 눌러요. 처음이면 이어서 **시작하기**를 눌러요.',
            alt: 'eatbid 로그인 화면에서 Google로 로그인을 누르면 단추가 Google로 이동 중으로 바뀌는 모습'
          },
          {
            scene: 'business',
            title: '**사업장 추가**를 눌러요',
            text: '사업자번호 10자리를 적고 눌러요. 사업장이 여럿이면 하나씩 더 추가해요.',
            alt: '사업자등록번호 칸에 900-00-10023을 적고 사업장 추가를 누르는 모습'
          }
        ]
      },
      {
        name: '확장 설치',
        tone: 'amber',
        steps: [
          {
            scene: 'store',
            title: '**Chrome에 추가**를 눌러요',
            text: '화면 위 **확장 설치**를 누르고 **크롬에 추가**를 누르면 크롬 웹 스토어가 열려요.',
            alt: 'Chrome 웹 스토어에서 Chrome에 추가를 누르면 확인하는 창이 뜨는 모습'
          },
          {
            scene: 'confirm',
            title: '**확장 프로그램 추가**를 눌러요',
            text: '진한 파란색 단추는 **취소**예요. 그 왼쪽 단추를 눌러요.',
            alt: '확인하는 창에서 진한 파란색 취소가 아니라 왼쪽의 확장 프로그램 추가를 누르는 모습'
          }
        ]
      },
      {
        name: 'eaT에서 값 넣기',
        tone: 'teal',
        steps: [
          {
            scene: 'door',
            title: '**eatbid 열기**를 눌러요',
            text: 'eaT에 로그인하고 넣을 공고의 상세 화면을 열면 오른쪽에 이 단추가 있어요. 누르면 eatbid 값이 나와요.',
            alt: 'eaT 공고 상세 오른쪽의 eatbid 열기를 누르면 옆에 예시푸드의 eatbid 추천이 나오는 모습'
          },
          {
            scene: 'fill',
            title: '**금액 칸에 넣기**를 눌러요',
            text: '큰 숫자가 eatbid 값이고, 그 아래가 금액이에요. 단추를 누르면 이 금액이 eaT 입찰금액 칸에 들어가요.',
            alt: '금액 칸에 넣기를 누르면 eaT 입찰금액 칸에 3,503,135원이 들어가는 모습'
          },
          {
            photo: 'amount',
            title: '입찰금액을 확인해요',
            text: 'eaT 입찰금액 칸에 들어간 금액이 맞으면 eaT의 입찰 단추를 직접 눌러요.',
            alt: 'eaT 공고 상세를 다시 그린 그림. 입찰금액 칸에 3,503,135원이 들어가 있다'
          }
        ]
      }
    ]
  },
  {
    name: '매일 보는 화면',
    note: '휴대폰에서도 돼요',
    sections: [
      {
        name: '홈',
        tone: 'sky',
        steps: [
          {
            photo: 'home',
            title: '**오늘 넣을 공고** 옆 **+**를 눌러요',
            text: '로그인하면 가장 먼저 보이는 화면이에요. **+**를 누르면 오늘 공고와 값이 마감 빠른 순서로 나와요.',
            alt: '홈 화면의 오늘 넣을 공고 10건과 마감 시각 시계'
          }
        ]
      },
      {
        name: '넣을 공고',
        tone: 'grey',
        steps: [
          {
            photo: 'work',
            title: '넣을 공고를 하나 눌러요',
            text: '위 메뉴 **넣을 공고**를 누르면 목록이 나와요. 마감이 가까운 공고가 위에 있어요.',
            alt: '넣을 공고 목록에서 예시중학교 공고'
          }
        ]
      },
      {
        name: '공고 상세',
        tone: 'teal',
        steps: [
          {
            photo: 'detail',
            title: '사업장을 눌러요',
            text: '{work}번 화면에서 공고를 누르면 공고 정보가 나와요. 그 맨 위의 학교 이름을 누르면 이 화면이 열려요. 누른 사업장 값이 맨 위에 크게 나와요.',
            alt: '공고 상세의 사업장 칸과 사업장마다 다른 eatbid 추천'
          },
          {
            photo: 'open',
            title: '**eaT에서 열기**를 눌러요',
            text: 'PC에서 누르면 eaT가 새 창으로 열려요. 같은 공고를 찾아서 열고 {door}번부터 똑같이 해요.',
            alt: '공고 상세 위쪽의 eaT에서 열기 단추'
          }
        ]
      },
      {
        name: '결과',
        tone: 'amber',
        steps: [
          {
            photo: 'results',
            title: '넣은 공고를 눌러요',
            text: '위 메뉴 **결과**를 누르면 목록이 나와요. 최근에 개찰한 공고가 위에 있어요.',
            alt: '결과 화면의 넣은 공고 목록'
          },
          {
            photo: 'opened',
            title: '내 등수를 봐요',
            text: '{results}번 화면에서 공고를 누르고 학교 이름을 누르면 이 화면이 열려요. 낙찰한 업체와 얼마나 차이 났는지도 나와요.',
            alt: '개찰한 공고의 2등과 낙찰값과의 차이'
          }
        ]
      }
    ]
  }
];

const pictureOf = (step: StepPicture) => ('scene' in step ? step.scene : step.photo);
const ORDER: readonly string[] = SOURCE.flatMap(({ sections }) =>
  sections.flatMap(({ steps }) => steps.map(pictureOf))
);

/** 이 이름의 그림이 몇 번인지다. 없는 이름을 적으면 글에 엉뚱한 번호가 남으므로 던진다. */
function numberOf(name: string): number {
  const index = ORDER.indexOf(name);
  if (index === -1) throw new Error(`설명서에 없는 그림 이름: ${name}`);
  return index + 1;
}

export const MANUAL_PARTS: readonly ManualPart[] = SOURCE.map((part) => ({
  ...part,
  sections: part.sections.map((section) => ({
    ...section,
    steps: section.steps.map((step) => ({
      ...step,
      no: numberOf(pictureOf(step)),
      text: step.text.replace(/\{(\w+)\}/g, (_, name: string) => `${numberOf(name)}`)
    }))
  }))
}));

/** 번호 고르기에 필요한 것만 담는다. 브라우저로 보내는 것은 이것뿐이다. */
export interface ManualIndexPart {
  readonly name: string;
  readonly sections: readonly {
    readonly name: string;
    readonly tone: ManualSection['tone'];
    readonly numbers: readonly number[];
  }[];
}

export const MANUAL_INDEX: readonly ManualIndexPart[] = MANUAL_PARTS.map(({ name, sections }) => ({
  name,
  sections: sections.map((section) => ({
    name: section.name,
    tone: section.tone,
    numbers: section.steps.map(({ no }) => no)
  }))
}));
