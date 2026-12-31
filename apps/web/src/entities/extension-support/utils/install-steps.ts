/**
 * @module 책임: 크롬 확장 설치 안내의 자료(단계 글·사진·누를 곳 좌표)와 확장이 지키는 일 세 문장을 소유한다. 그리는 부품과 나눠 두어
 * 설치 화면 밖의 화면도 같은 자료를 가져다 쓴다(#1595).
 *
 * 사진은 실제 크롬 화면이다. 크롬이나 스토어의 화면이 바뀌면 `public/extension-guide`의 사진과 여기의 좌표를 함께 바꾼다.
 */

export interface InstallPhoto {
  /** `public/` 아래 주소다. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  /** 늘 거치는 사진이 아닐 때 어느 때의 화면인지 사진 위에 적는 말이다. */
  readonly caption?: string;
  /** 누를 곳 `[왼쪽, 위, 너비, 높이]`(사진 원본 픽셀)이다. 누를 것이 없는 사진은 null이다. */
  readonly mark: readonly [number, number, number, number] | null;
}

export interface InstallStep {
  readonly title: string;
  /** 해요체 문장이다. `**…**`는 화면에 보이는 단추 이름이다. 덧붙일 말이 없으면 비운다. */
  readonly texts: readonly string[];
  readonly photos: readonly InstallPhoto[];
}

export const EXTENSION_PROMISES = [
  'eaT 비밀번호는 받지 않아요',
  '입찰금액 칸은 사장님이 단추를 누를 때만 채워요',
  '제출은 사장님이 eaT에서 직접 해요'
] as const;

function photo(
  name: string,
  width: number,
  height: number,
  alt: string,
  mark: InstallPhoto['mark'],
  caption?: string
): InstallPhoto {
  return { src: `/extension-guide/${name}.webp`, width, height, alt, mark, caption };
}

export const INSTALL_STEPS: readonly InstallStep[] = [
  {
    title: 'Chrome에 추가를 눌러요',
    texts: [
      '맨 위의 **크롬에 추가** 단추를 누르면 크롬 웹 스토어가 새 탭으로 열려요.',
      '열린 화면에서 **Chrome에 추가**를 눌러요.',
      '엣지라면 화면 위 알림에서 먼저 **허용**을 눌러 주세요.'
    ],
    photos: [
      photo(
        'store',
        1000,
        145,
        '크롬 웹 스토어의 eatbid와 Chrome에 추가 단추',
        [714, 47, 214, 60],
        '크롬 웹 스토어 화면'
      )
    ]
  },
  {
    title: '확장 프로그램 추가를 눌러요',
    texts: ['왼쪽의 **확장 프로그램 추가**를 눌러요.', '파란 단추는 **취소**예요.'],
    photos: [
      photo('confirm', 675, 297, '추가할지 묻는 창의 확장 프로그램 추가 단추', [318, 210, 219, 57])
    ]
  },
  {
    title: '주소창 옆에서 파란 e 단추를 찾아요',
    texts: ['보이면 바로 6번으로 넘어가세요.', '안 보이면 4번으로 넘어가세요.'],
    photos: [photo('toolbar', 770, 130, '주소창 옆에 eatbid 단추가 있는 모습', [523, 71, 48, 48])]
  },
  {
    title: '퍼즐 모양 단추를 눌러요',
    texts: ['주소창 오른쪽에 있어요.'],
    photos: [photo('puzzle', 770, 130, '주소창 오른쪽의 퍼즐 모양 단추', [575, 69, 51, 51])]
  },
  {
    title: 'eatbid 옆 압정을 눌러요',
    texts: [
      '압정이 없으면 점 세 개를 누른 다음 **툴바에 고정**을 눌러요.',
      '고정하면 eatbid 단추가 늘 보여요.'
    ],
    photos: [
      photo(
        'extensions-menu',
        674,
        340,
        '확장 프로그램 목록의 eatbid 옆 점 세 개',
        [574, 171, 48, 48],
        '압정이 없을 때'
      ),
      photo('pin-menu', 383, 284, 'eatbid 메뉴의 툴바에 고정', [12, 240, 150, 38], '압정이 없을 때')
    ]
  },
  {
    title: 'eaT 공고에서 파란 e 단추를 눌러요',
    texts: [
      'eaT에 로그인하고 투찰할 공고의 상세 화면을 연 뒤에 눌러요.',
      '**eatbid 로그인**이 보이면 눌러서 로그인해요.',
      '화면 오른쪽에 eatbid 추천 창이 열려요.'
    ],
    photos: [
      photo('toolbar', 770, 130, '주소창 옆의 eatbid 단추', [523, 71, 48, 48]),
      photo('panel', 1000, 310, '공고 상세 옆에 eatbid 추천이 나온 예시 화면', null)
    ]
  }
];
