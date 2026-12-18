/**
 * @module 책임: 지금 Chrome이 eatbid 확장의 사이드 패널(`chrome.sidePanel`, Chrome 114+)을 돌릴 수 있는지와, 못 돌리면 사장님이 할 일
 * (크롬 업데이트·컴퓨터 바꾸기)을 User-Agent Client Hints로 가른다. 확장 manifest의 `minimum_chrome_version`과 같은 하한을 쓴다(ADR 0126, #1115).
 */

/** 확장 manifest의 `minimum_chrome_version`과 같아야 한다. 웹에서는 `chrome.sidePanel`을 볼 수 없어 판 번호로 가른다. */
export const SIDE_PANEL_MIN_CHROMIUM = 114;

/**
 * `supported`면 평소대로 추가 단추를 둔다. 나머지는 할 일이다. `update-chrome`은 크롬만 올리면 되고, `change-computer`는 Windows 7·8처럼
 * 크롬이 114까지 오지 않는 OS라 업데이트가 막다른 길이며, `either`는 OS를 알 수 없어 두 할 일을 함께 보인다.
 */
export type SidePanelAdvice = 'supported' | 'update-chrome' | 'change-computer' | 'either';

export interface ClientHintBrand {
  readonly brand: string;
  readonly version: string;
}

export interface SidePanelHints {
  /** 낮은 엔트로피 힌트. 크롬 계열인데 없으면 Chromium 90보다 오래된 것이다. */
  readonly brands?: readonly ClientHintBrand[];
  /** 낮은 엔트로피 힌트(`Windows`·`macOS` …). */
  readonly platform?: string;
  /** 높은 엔트로피 힌트. 아직 받지 못했거나 거절되면 없다. */
  readonly platformVersion?: string;
}

function isTooOld(brands: readonly ClientHintBrand[] | undefined): boolean {
  if (brands === undefined) return true;
  const chromium = brands.find((entry) => entry.brand === 'Chromium');
  if (chromium === undefined) return false;
  const major = Number.parseInt(chromium.version, 10);
  return !Number.isNaN(major) && major < SIDE_PANEL_MIN_CHROMIUM;
}

/**
 * 크롬·엣지에서 부른다고 가정한다(다른 브라우저와 휴대폰은 `classifyBrowser`가 먼저 거른다). user agent 문자열은 읽지 않는다.
 * Windows의 `platformVersion`은 7·8·8.1이 `0.x`이고 10 이상이 `1.0.0` 이상이다(Microsoft의 Client Hints 안내). 크롬은 Windows 7·8에서
 * 109가 마지막이라 그 OS면 컴퓨터를 바꾸는 것만 할 일로 준다.
 */
export function sidePanelAdvice({
  brands,
  platform,
  platformVersion
}: SidePanelHints): SidePanelAdvice {
  if (!isTooOld(brands)) return 'supported';
  if (platform === undefined) return 'either';
  // Windows가 아니면 낮은 엔트로피 값만으로 정해진다 — OS 판을 기다리지 않는다.
  if (platform !== 'Windows') return 'update-chrome';
  if (platformVersion === undefined) return 'either';
  const major = Number.parseInt(platformVersion, 10);
  if (Number.isNaN(major)) return 'either';
  return major < 1 ? 'change-computer' : 'update-chrome';
}
