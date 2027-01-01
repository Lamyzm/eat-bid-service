/** @module 책임: 크롬 확장 칸을 펼친 판에 서는 추가 단추다. 브라우저를 가려 할 일을 고르는 것은 `ExtensionActions`가 하고, 여기서는 칸의 글자색만 입힌다. */
import { ExtensionActions } from '@/entities/extension-support/components/extension-actions';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

export function AddExtension() {
  return (
    <div className='[&_a]:bg-tile-ink [&_a]:text-tile-ground [&_a:hover]:bg-tile-ink/90 [&_p]:text-tile-ink'>
      <ExtensionActions storeUrl={EXTENSION_STORE_URL} primary />
    </div>
  );
}
