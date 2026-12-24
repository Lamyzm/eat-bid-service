/** @module 책임: 결과의 칸들이 업체를 부르는 이름을 하나로 정한다. 상호를 못 읽은 업체를 지어내지 않고 같은 말로 부른다. */
import { shortFirmName } from '@/shared/lib/short-firm-name';

export function firmNameOf(name: string | null): string {
  return name === null ? '이름 없는 업체' : shortFirmName(name);
}
