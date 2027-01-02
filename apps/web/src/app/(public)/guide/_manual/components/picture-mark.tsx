/** @module 책임: 사진과 움직이는 그림에서 누를 곳에 두르는 주황 테 하나를 그린다(#1633). 꾸밈이라 읽어 주지 않는다 — 누를 것은 제목이 말한다. */
import { boxStyle, type PictureBox } from '../utils/picture-box';

export function PictureMark({ at, part }: { readonly at: PictureBox; readonly part?: string }) {
  return <i aria-hidden data-slot='manual-mark' data-part={part} style={boxStyle(at)} />;
}
