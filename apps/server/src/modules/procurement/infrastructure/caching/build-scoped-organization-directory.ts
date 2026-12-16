/**
 * @module 책임: 머리 찾기의 기관 목록을 활성 회차 요약 build 하나에 한 번만 만들어 프로세스 안에 두고, build가 바뀌면 다시 만드는 동안 이전 목록으로
 * 답하는 일을 소유한다(#938).
 *
 * 기관 이름은 기관 코드의 관측 라벨이라 요청마다 1만여 기관의 라벨을 짚으면 수 초가 걸린다(운영 2026-12-16: 학교 이름 부분일치 1.4초, 목록 만들기
 * 4.3초). 목록은 build 하나가 완전히 정하고 누가 묻든 같은 공개 사실이라 pod 안에서 나눠 써도 된다(ADR 0113 결정 3). 활성 build id 읽기는
 * partial unique 색인 한 줄이다.
 */
import type { OrganizationDirectorySource } from "../../application/head-search";
import type { HeadSearchReader, OrganizationDirectory } from "../../application/head-search-reader";

export class BuildScopedOrganizationDirectory implements OrganizationDirectorySource {
  #current: OrganizationDirectory | null = null;
  #pending: { readonly buildId: bigint; readonly load: Promise<OrganizationDirectory> } | null = null;

  constructor(private readonly reader: HeadSearchReader) {}

  /**
   * 활성 build의 목록이다. 아직 빌드된 적이 없으면 null이다. 처음 한 번은 만들기를 기다리고, 그 뒤 build가 바뀌면 새 목록을 뒤에서 만들며 이전
   * build의 목록으로 답한다 — 하루 네 번 바뀌는 build마다 찾는 사람이 수 초를 기다리지 않게 한다. 뒤에서 만들다 실패하면 다음 요청이 다시 만든다.
   */
  async read(): Promise<OrganizationDirectory | null> {
    const buildId = await this.reader.readActiveDirectoryBuildId();
    if (buildId === null) return null;
    if (this.#current?.buildId === buildId) return this.#current;
    const load = this.#load(buildId);
    if (this.#current === null) return load;
    load.catch(() => undefined);
    return this.#current;
  }

  /** 같은 build를 여러 요청이 동시에 만들지 않게 진행 중인 읽기 하나를 나눠 쓴다. */
  #load(buildId: bigint): Promise<OrganizationDirectory> {
    if (this.#pending?.buildId === buildId) return this.#pending.load;
    const load = this.reader.readOrganizationDirectory(buildId).then((directory) => {
      this.#current = directory;
      return directory;
    }).finally(() => {
      if (this.#pending?.load === load) this.#pending = null;
    });
    this.#pending = { buildId, load };
    return load;
  }
}
