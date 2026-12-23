/**
 * @module 책임: 서버 운영 파일의 계층 방향, controller의 DB 접근, 모듈 사이 내부 import와 순환을 TypeScript 해석 결과로 찾아 위반 목록으로 돌려준다.
 * 무엇을 실패로 볼지와 옛 위반 목록은 `tools/architecture/check-server-layers.mjs`가 갖는다.
 */
import { existsSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const toolsDirectory = dirname(fileURLToPath(import.meta.url));

export type ArchitectureRule =
  | "controller-database-boundary"
  | "domain-framework-free"
  | "application-dependency-direction"
  | "effect-runner-only"
  | "non-literal-module-reference"
  | "root-module-import-only"
  | "cross-feature-internal-import"
  | "source-dependency-cycle";

export interface ArchitectureViolation {
  readonly rule: ArchitectureRule;
  /** 줄 번호가 바뀌어도 같은 위반이면 같은 열쇠. 옛 위반 목록(`tools/architecture/check-server-layers.mjs`)이 이 값으로 견준다. */
  readonly key: string;
  readonly file: string;
  readonly line: number;
  readonly message: string;
}

export interface CheckArchitectureOptions {
  readonly projectPath?: string;
}

interface Dependency {
  readonly specifier: string;
  readonly target?: string;
  readonly line: number;
}

interface NonLiteralModuleReference {
  readonly kind: "dynamic import" | "require";
  readonly line: number;
}

interface SourceNode {
  readonly file: ts.SourceFile;
  readonly dependencies: Dependency[];
  readonly nonLiteralModuleReferences: NonLiteralModuleReference[];
}

interface ModuleReference {
  readonly specifier?: string;
  readonly node: ts.Node;
  readonly kind: "static import" | "dynamic import" | "require";
}

interface ReachableDependency {
  readonly dependency: Dependency;
  readonly owner: string;
  readonly path: readonly string[];
}

const productionFile = (fileName: string): boolean =>
  // TypeScript는 Windows에서도 경로를 `/`로 준다. `path.sep`으로 견주면 이 PC와 CI의 판정이 갈린다.
  !/\.(?:test|spec)\.tsx?$/.test(fileName) && !/[\\/]testing[\\/]/.test(fileName);

const normalize = (path: string): string => resolve(path).replaceAll("\\", "/");

function lineOf(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function moduleReferences(sourceFile: ts.SourceFile): ModuleReference[] {
  const references: ModuleReference[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      && node.moduleSpecifier
      && ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      references.push({
        specifier: node.moduleSpecifier.text,
        node: node.moduleSpecifier,
        kind: "static import",
      });
    } else if (
      ts.isImportEqualsDeclaration(node)
      && ts.isExternalModuleReference(node.moduleReference)
      && node.moduleReference.expression
      && ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      references.push({
        specifier: node.moduleReference.expression.text,
        node: node.moduleReference.expression,
        kind: "static import",
      });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
      references.push({ specifier: node.argument.literal.text, node: node.argument.literal, kind: "static import" });
    } else if (ts.isCallExpression(node)) {
      const kind = node.expression.kind === ts.SyntaxKind.ImportKeyword
        ? "dynamic import"
        : ts.isIdentifier(node.expression) && node.expression.text === "require"
          ? "require"
          : undefined;
      if (kind) {
        const [argument] = node.arguments;
        references.push({
          specifier: argument && ts.isStringLiteralLike(argument) ? argument.text : undefined,
          node: argument ?? node,
          kind,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return references;
}

function isPackage(specifier: string, packageName: string): boolean {
  return specifier === packageName || specifier.startsWith(`${packageName}/`);
}

function isDatabasePackage(specifier: string): boolean {
  return ["drizzle-orm", "postgres", "@eatbid/db"].some((name) => isPackage(specifier, name));
}

function isDomainForbiddenPackage(specifier: string): boolean {
  return ["@nestjs", "effect", "drizzle-orm", "zod", "express", "@types/express"]
    .some((name) => isPackage(specifier, name))
    || ["http", "https", "node:http", "node:https"].includes(specifier);
}

function isDatabaseSchemaPath(fileName: string): boolean {
  const path = normalize(fileName).toLowerCase();
  return path.includes("/packages/db/")
    || path.includes("/database/schema/")
    || path.endsWith("/database/schema.ts")
    || path.includes("/db/schema/")
    || path.endsWith("/db/schema.ts");
}

function resolvedAlias(checker: ts.TypeChecker, symbol: ts.Symbol | undefined): ts.Symbol | undefined {
  const visited = new Set<ts.Symbol>();
  let current = symbol;
  while (current && current.flags & ts.SymbolFlags.Alias && !visited.has(current)) {
    visited.add(current);
    current = checker.getAliasedSymbol(current);
  }
  return current;
}

function isNestControllerSymbol(checker: ts.TypeChecker, node: ts.Node): boolean {
  const symbol = resolvedAlias(checker, checker.getSymbolAtLocation(node));
  return symbol?.getName() === "Controller"
    && symbol.declarations?.some((declaration) =>
      normalize(declaration.getSourceFile().fileName).includes("/node_modules/@nestjs/common/")) === true;
}

function isController(sourceFile: ts.SourceFile, checker: ts.TypeChecker): boolean {
  if (/\.controller\.tsx?$/.test(sourceFile.fileName.replaceAll("\\", "/"))) return true;
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found || !ts.isClassDeclaration(node)) return;
    for (const decorator of ts.getDecorators(node) ?? []) {
      const expression = decorator.expression;
      const decoratorTarget = ts.isCallExpression(expression) ? expression.expression : expression;
      if (isNestControllerSymbol(checker, decoratorTarget)) {
        found = true;
      }
    }
  };
  sourceFile.forEachChild(visit);
  return found;
}

function moduleMetadata(sourceFile: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  for (const statement of sourceFile.statements) {
    if (!ts.isClassDeclaration(statement) || statement.name?.text !== "AppModule") continue;
    for (const decorator of ts.getDecorators(statement) ?? []) {
      const expression = decorator.expression;
      if (!ts.isCallExpression(expression) || !ts.isIdentifier(expression.expression)
        || expression.expression.text !== "Module") continue;
      const [metadata] = expression.arguments;
      if (metadata && ts.isObjectLiteralExpression(metadata)) return metadata;
    }
  }
  return undefined;
}

function isImportOnlyMetadata(metadata: ts.ObjectLiteralExpression | undefined): boolean {
  if (!metadata || metadata.properties.length !== 1) return false;
  const [property] = metadata.properties;
  if (!property || !ts.isPropertyAssignment(property) || ts.isComputedPropertyName(property.name)) {
    return false;
  }
  return (ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))
    && property.name.text === "imports";
}

function featureOf(fileName: string): string | undefined {
  const match = normalize(fileName).match(/\/src\/modules\/([^/]+)\//);
  return match?.[1];
}

function relativeFile(projectRoot: string, fileName: string): string {
  return relative(projectRoot, fileName).replaceAll("\\", "/");
}

/** 서로 오갈 수 있는 파일끼리 같은 번호를 준다(강한 연결 요소). 순환에 들지 않은 파일은 담지 않는다. */
function cyclicGroups(nodes: ReadonlyMap<string, SourceNode>): ReadonlyMap<string, number> {
  const targetsOf = (fileName: string): string[] =>
    (nodes.get(fileName)?.dependencies ?? []).flatMap(({ target }) => target !== undefined && nodes.has(target) ? [target] : []);
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const open: string[] = [];
  const groups = new Map<string, number>();
  const visit = (fileName: string): void => {
    const index = order.size;
    order.set(fileName, index);
    low.set(fileName, index);
    open.push(fileName);
    for (const target of targetsOf(fileName)) {
      if (!order.has(target)) visit(target);
      if (open.includes(target)) low.set(fileName, Math.min(low.get(fileName)!, low.get(target)!));
    }
    if (low.get(fileName) !== index) return;
    const members = open.splice(open.indexOf(fileName));
    if (members.length > 1 || targetsOf(fileName).includes(fileName)) for (const member of members) groups.set(member, index);
  };
  for (const fileName of nodes.keys()) if (!order.has(fileName)) visit(fileName);
  return groups;
}

export function checkArchitecture(options: CheckArchitectureOptions = {}): ArchitectureViolation[] {
  const projectPath = resolve(options.projectPath ?? resolve(toolsDirectory, "../tsconfig.json"));
  const projectRoot = dirname(projectPath);
  const configResult = ts.readConfigFile(projectPath, ts.sys.readFile);
  if (configResult.error) {
    throw new Error(ts.flattenDiagnosticMessageText(configResult.error.messageText, "\n"));
  }
  const parsed = ts.parseJsonConfigFileContent(configResult.config, ts.sys, projectRoot, undefined, projectPath);
  // 시험을 root에서 빼면 시험만 쓰는 선언 파일을 읽지 않는다. 판정은 아래에서 운영 파일만 보므로 결과는 같다.
  const program = ts.createProgram({ rootNames: parsed.fileNames.filter((name) => productionFile(resolve(name))), options: parsed.options });
  const checker = program.getTypeChecker();
  const sourceRoot = normalize(resolve(projectRoot, "src"));
  const sourceFiles = program.getSourceFiles().filter((file) =>
    productionFile(file.fileName) && normalize(file.fileName).startsWith(`${sourceRoot}/`));
  const nodes = new Map<string, SourceNode>();
  const resolutionCache = ts.createModuleResolutionCache(projectRoot, (name) => name, parsed.options);

  for (const file of sourceFiles) {
    const references = moduleReferences(file);
    const dependencies = references.flatMap(({ specifier, node }) => {
      if (specifier === undefined) return [];
      const resolvedModule = ts.resolveModuleName(
        specifier,
        file.fileName,
        parsed.options,
        ts.sys,
        resolutionCache,
      ).resolvedModule;
      const candidate = resolvedModule ? normalize(resolvedModule.resolvedFileName) : undefined;
      return [{
        specifier,
        target: candidate,
        line: lineOf(file, node),
      }];
    });
    const nonLiteralModuleReferences: NonLiteralModuleReference[] = references.flatMap(
      ({ specifier, node, kind }) => specifier === undefined && kind !== "static import"
        ? [{ kind, line: lineOf(file, node) }]
        : [],
    );
    nodes.set(normalize(file.fileName), { file, dependencies, nonLiteralModuleReferences });
  }

  const violations: ArchitectureViolation[] = [];
  const add = (rule: ArchitectureRule, file: ts.SourceFile, line: number, message: string, target?: string): void => {
    const source = relativeFile(projectRoot, file.fileName);
    if (!violations.some((item) => item.rule === rule && item.file === source && item.line === line && item.message === message)) {
      const key = `${source} -> ${target === undefined ? message : relativeFile(projectRoot, target)}`;
      violations.push({ rule, key, file: source, line, message });
    }
  };

  const reachableDependencies = (start: string): ReachableDependency[] => {
    const found: ReachableDependency[] = [];
    const visited = new Set<string>();
    const visit = (fileName: string, path: readonly string[]): void => {
      if (visited.has(fileName)) return;
      visited.add(fileName);
      for (const dependency of nodes.get(fileName)?.dependencies ?? []) {
        found.push({ dependency, owner: fileName, path });
        if (dependency.target && nodes.has(dependency.target)) {
          visit(dependency.target, [...path, dependency.target]);
        }
      }
    };
    visit(start, [start]);
    return found;
  };

  for (const [fileName, node] of nodes) {
    for (const reference of node.nonLiteralModuleReferences) {
      add(
        "non-literal-module-reference",
        node.file,
        reference.line,
        `Non-literal ${reference.kind} module specifier cannot be proven safe.`,
      );
    }

    if (isController(node.file, checker)) {
      for (const { dependency, owner, path } of reachableDependencies(fileName)) {
        if (isDatabasePackage(dependency.specifier)
          || (dependency.target !== undefined && isDatabaseSchemaPath(dependency.target))) {
          const edgeOwner = nodes.get(owner)?.file ?? node.file;
          add(
            "controller-database-boundary",
            edgeOwner,
            dependency.line,
            `Controller path '${path.map((item) => relativeFile(projectRoot, item)).join(" -> ")}' reaches database dependency '${dependency.specifier}'.`,
          );
        }
      }
    }

    if (fileName.includes("/domain/")) {
      for (const { dependency, owner } of reachableDependencies(fileName)) {
        if (isDomainForbiddenPackage(dependency.specifier)) {
          add(
            "domain-framework-free",
            nodes.get(owner)?.file ?? node.file,
            dependency.line,
            `Domain reaches forbidden dependency '${dependency.specifier}'.`,
          );
        }
      }
    }

    if (fileName.includes("/application/")) {
      for (const { dependency, owner } of reachableDependencies(fileName)) {
        if (dependency.target && (dependency.target.includes("/presentation/")
          || dependency.target.includes("/infrastructure/"))) {
          add(
            "application-dependency-direction",
            nodes.get(owner)?.file ?? node.file,
            dependency.line,
            `Application reaches forbidden layer '${relativeFile(projectRoot, dependency.target)}'.`,
          );
        }
      }
    }

    const sourceFeature = featureOf(fileName);
    if (sourceFeature) {
      for (const dependency of node.dependencies) {
        if (!dependency.target) continue;
        const targetFeature = featureOf(dependency.target);
        if (targetFeature && targetFeature !== sourceFeature
          && (dependency.target.includes("/presentation/") || dependency.target.includes("/infrastructure/"))) {
          add(
            "cross-feature-internal-import",
            node.file,
            dependency.line,
            `Feature '${sourceFeature}' imports internal layer of feature '${targetFeature}'.`,
            dependency.target,
          );
        }
      }
    }

    if (!fileName.endsWith("/platform/effect/effect-runner.ts")) {
      const visit = (astNode: ts.Node): void => {
        if (ts.isCallExpression(astNode)) {
          const symbol = resolvedAlias(checker, checker.getSymbolAtLocation(astNode.expression));
          const symbolName = symbol?.getName();
          const declaredByEffect = symbol?.declarations?.some((declaration) => {
            const declarationPath = normalize(declaration.getSourceFile().fileName);
            return declarationPath.includes("/node_modules/effect/");
          });
          if (declaredByEffect && symbolName?.startsWith("runPromise")) {
            add(
              "effect-runner-only",
              node.file,
              lineOf(node.file, astNode),
              `Effect.${symbolName} may only be called by EffectRunner.`,
            );
          }
        }
        ts.forEachChild(astNode, visit);
      };
      visit(node.file);
    }
  }

  const rootModule = nodes.get(normalize(resolve(projectRoot, "src/app.module.ts")));
  if (rootModule) {
    const metadata = moduleMetadata(rootModule.file);
    if (!isImportOnlyMetadata(metadata)) {
      add(
        "root-module-import-only",
        rootModule.file,
        metadata ? lineOf(rootModule.file, metadata) : 1,
        "Root AppModule metadata must contain only an imports declaration.",
      );
    }
  }

  // 순환은 그 안의 import마다 적는다. 깊이 우선 탐색이 찾은 고리 하나로 적으면 파일 하나를 더한 것만으로 다른 고리가 잡혀, 새 순환이 없는데도
  // 옛 위반 목록과 어긋난다.
  const cycles = cyclicGroups(nodes);
  for (const [fileName, node] of nodes) {
    for (const dependency of node.dependencies) {
      if (dependency.target === undefined || !cycles.has(fileName) || cycles.get(fileName) !== cycles.get(dependency.target)) continue;
      add(
        "source-dependency-cycle",
        node.file,
        dependency.line,
        `Source dependency cycle: ${relativeFile(projectRoot, fileName)} -> ${relativeFile(projectRoot, dependency.target)}`,
        dependency.target,
      );
    }
  }

  return violations.sort((left, right) =>
    left.file.localeCompare(right.file) || left.line - right.line || left.rule.localeCompare(right.rule));
}

if (import.meta.main) {
  const projectPath = process.argv[2] ? resolve(process.argv[2]) : resolve(toolsDirectory, "../tsconfig.json");
  if (!existsSync(projectPath)) throw new Error(`TypeScript project not found: ${projectPath}`);
  const violations = checkArchitecture({ projectPath });
  for (const violation of violations) {
    console.error(`${violation.file}:${violation.line} [${violation.rule}] ${violation.message}`);
  }
  if (violations.length > 0) process.exitCode = 1;
  else console.log("Server architecture check passed with 0 violations.");
}
