/**
 * @module 책임: 업체 찾기의 결과가 아닌 상태 다섯(빈 칸·한 글자·이용권 없음·오늘 찾기 다 씀·찾은 업체 없음)을 판 안 한 덩이로 그린다.
 */
import { EmptyState } from '@/shared/ui/empty-state';

export type SearchStateKind = 'idle' | 'short' | 'no-pass' | 'limit' | 'none';

export function SearchState({ kind, q }: { readonly kind: SearchStateKind; readonly q: string }) {
  switch (kind) {
    case 'idle':
      return (
        <EmptyState title='업체 이름을 넣으면 찾아요' description='두 글자부터 찾을 수 있어요.' />
      );
    case 'short':
      return <EmptyState title='두 글자부터 찾을 수 있어요' />;
    case 'no-pass':
      return (
        <EmptyState
          title='다른 업체 조회는 이용권이 있어야 해요'
          description='이용권이 있으면 다른 업체가 넣은 공고를 볼 수 있어요.'
        />
      );
    case 'limit':
      return (
        <EmptyState
          title='오늘 찾을 수 있는 횟수를 다 썼어요'
          description='내일 0시부터 다시 찾을 수 있어요.'
        />
      );
    case 'none':
      return <EmptyState title={`‘${q}’ 검색 결과가 없어요.`} />;
  }
}
