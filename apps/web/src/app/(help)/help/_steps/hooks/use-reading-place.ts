/** @module 책임: 글을 내리는 동안 지금 읽는 자리를 지켜본다(#1713). 읽는 높이를 지난 마지막 자리가 지금이다. */
import { useEffect, useState } from 'react';

/** 화면 위에서 40%까지를 이미 지난 것으로 본다. 아래로는 막지 않고 위로는 끝없이 넓혀, 한 번에 맨 끝으로 가도 지나친 자리를 놓치지 않는다. */
const READ = '1000000px 0px -60% 0px';

export function useReadingPlace(ids: readonly string[]): string | undefined {
  const [now, setNow] = useState(ids[0]);
  // 목록은 그릴 때마다 새로 만들어진다. 이름이 그대로면 다시 지켜보지 않는다.
  const names = ids.join(' ');
  useEffect(() => {
    const ids = names.split(' ');
    const passed = new Set<string>();
    const reading = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) passed.add(target.id);
          else passed.delete(target.id);
        }
        setNow(ids.findLast((id) => passed.has(id)) ?? ids[0]);
      },
      { rootMargin: READ }
    );
    for (const id of ids) {
      const place = document.getElementById(id);
      if (place !== null) reading.observe(place);
    }
    return () => reading.disconnect();
  }, [names]);
  return now;
}
