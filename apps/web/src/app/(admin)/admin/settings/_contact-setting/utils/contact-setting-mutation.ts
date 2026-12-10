/**
 * @module 책임: 운영 설정 두 칸의 저장 명령이 함께 쓰는 mutation key를 소유한다(#401).
 *
 * 두 칸은 같은 설정을 통째로 바꾸는 한 명령을 보낸다. 같은 key로 묶어야 한 칸이 저장 중일 때 다른 칸이 그것을 보고 기다린다.
 */
export const CONTACT_SETTING_MUTATION_KEY = ['operator', 'contact-setting', 'put'] as const;
