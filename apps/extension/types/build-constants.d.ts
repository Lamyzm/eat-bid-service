// wxt.config.ts의 vite define이 빌드 때 바꿔 넣는 상수다. 배포 zip은 운영 사이트 주소, e2e 빌드는 가짜 Server 주소다.
declare const EATBID_SITE_ORIGIN: string;
// 쓸 eaT 탭이 없을 때 여는 첫 화면이다. 배포 zip은 진짜 eaT, e2e 빌드는 가짜 eaT다.
declare const EATBID_EAT_START_URL: string;
