/**
 * @module 책임: 분석 조회들의 예상 실패를 공개 Problem taxonomy로 옮기는 한 규칙을 소유한다 — 없는 기관·지역, 의존성 장애, 이력의 커서·build
 * 교체가 조회마다 같은 status·code로 나가게 한다. 알 수 없는 결함은 그대로 돌려 전역 필터에 맡긴다.
 */
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { AnalysisRegionNotFound } from "../../../application/analysis-axes";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { AnalysisHistoryBuildChanged, AnalysisHistoryCursorInvalid } from "../../../application/find-analysis-history";
import { OrganizationNotFound } from "../../../application/organization-not-found";

export function analysisFailureOf(error: unknown): unknown {
  if (error instanceof OrganizationNotFound) return new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
  // 지역 코드값은 자원별 404 allowlist에 없다. 없는 지역은 일반 NOT_FOUND로 닫는다.
  if (error instanceof AnalysisRegionNotFound) return new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) {
    return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  }
  // 요청 오류(다른 목록의 커서)와 기준이 사라진 것(build 교체)을 나눠야 화면이 고칠지 처음부터 다시 읽을지 안다.
  if (error instanceof AnalysisHistoryCursorInvalid) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof AnalysisHistoryBuildChanged) return new ConflictException({ code: "CONFLICT" });
  return error;
}
