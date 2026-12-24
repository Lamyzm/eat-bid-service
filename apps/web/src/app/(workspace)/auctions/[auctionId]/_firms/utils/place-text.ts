/** @module 책임: 한 공고에서의 등수를 읽는 글(`3등`, `하한미달`)로 바꾼다. */
import type { FirmPlace } from './firm-rows';

export function placeText(place: FirmPlace): string {
  switch (place.kind) {
    case 'place':
      return `${place.place}등`;
    case 'low':
      return '하한미달';
    case 'unknown':
      return '등수 모름';
    case 'absent':
      return '안 넣음';
  }
}
