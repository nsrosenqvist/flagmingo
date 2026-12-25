import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { EXCEPTIONS, EXTENSIONS, LAYERS, SCANNED, type Exception, type Layer, type Target } from './rules.ts';
import { lex, linesMatching, scriptOf, specifiersOf, type Lexed, type Specifier } from './source.ts';

/** A file to check: its path from the repository root (with `/`) and its text. */
export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const isRelative = (specifier: string) => specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../');

/** The package or app a file belongs to: `packages/<name>/` or `apps/<name>/`. */
export const packageOf = (path: string): string => `${path.split('/').slice(0, 2).join('/')}/`;

/** Where a relative specifier points, from the repository root. */
export const resolved = (file: string, specifier: string): string => posix.normalize(posix.join(posix.dirname(file), specifier));

/**
 * Where a specifier that is a path points, from the repository root: a relative one from its file, a root-absolute one
 * (`/src/…`, as Vite reads it) from its package. A package name is no path: `undefined`.
 */
export function pathOf(file: string, specifier: string): string | undefined {
  if (isRelative(specifier)) return resolved(file, specifier);
  if (specifier.startsWith('/')) return posix.join(packageOf(file), posix.normalize(specifier));
  return undefined;
}

const inFolder = (path: string, folder: string) => `${path}/`.startsWith(folder);

/** Whether a file is one of a layer's: under one of its folders, or one of its files, and not left out of it. */
export const isIn = (path: string, layer: Layer): boolean =>
  !layer.except?.includes(path) && layer.files.some((each) => (each.endsWith('/') ? path.startsWith(each) : path === each));

function matches(target: Target, file: string, specifier: string): boolean {
  if ('package' in target) return specifier === target.package || specifier.startsWith(`${target.package}/`);
  const path = pathOf(file, specifier);
  if (path === undefined) return false;
  if ('module' in target) return path.replace(EXTENSIONS, '') === target.module;
  return inFolder(path, target.folder) && (target.ending === undefined || path.endsWith(target.ending));
}

/** A file as the rules read it: its path, its specifiers and its code, lexed once. */
interface Read {
  readonly path: string;
  readonly specifiers: readonly Specifier[];
  readonly lexed: Lexed;
}

/** The relative paths that leave the file's package, past the exceptions; the exceptions it uses go into `used`. */
function escapes({ path, specifiers }: Read, exceptions: readonly Exception[], used: Set<Exception>): string[] {
  const root = packageOf(path);
  return specifiers.flatMap(({ specifier, line }) => {
    if (!isRelative(specifier) || inFolder(resolved(path, specifier), root)) return [];
    const exception = exceptions.find((each) => each.file === path && each.specifier === specifier);
    if (exception) used.add(exception);
    return exception ? [] : [`${path}:${line}: '${specifier}' leaves ${root} by a relative path; import the package by its name`];
  });
}

/** The specifiers past a layer's Imports, and those it may never have. */
function importViolations(layer: Layer, { path, specifiers }: Read): string[] {
  return specifiers.flatMap(({ specifier, line, typeOnly }) => [
    ...(layer.imports && !layer.imports.some((target) => matches(target, path, specifier))
      ? [`${path}:${line}: ${layer.name} may not import '${specifier}'`]
      : []),
    ...(layer.never?.some((target) => matches(target, path, specifier)) ? [`${path}:${line}: ${layer.name} may never import '${specifier}'`] : []),
    ...(!typeOnly && layer.typesOnly?.some((target) => matches(target, path, specifier))
      ? [`${path}:${line}: ${layer.name} may import only types from '${specifier}'`]
      : []),
  ]);
}

/** Where the code uses a name its layer bans. */
function bannedUses(layer: Layer, { path, lexed }: Read): string[] {
  return (layer.banned ?? []).flatMap(({ name, pattern }) => linesMatching(lexed, pattern).map((line) => `${path}:${line}: ${layer.name} may not use ${name}`));
}

/** Every broken rule in the files, as `path:line: what`. Empty when the code keeps them all. */
export function violations(files: readonly SourceFile[], layers: readonly Layer[] = LAYERS, exceptions: readonly Exception[] = EXCEPTIONS): string[] {
  const found: string[] = [];
  const used = new Set<Exception>();
  for (const { path, text } of files) {
    const lexed = lex(scriptOf(path, text));
    const file: Read = { path, lexed, specifiers: specifiersOf(lexed) };
    const own = layers.filter((layer) => isIn(path, layer));
    if (own.length === 0) found.push(`${path}: belongs to no layer; place it in tools/architecture/src/rules.ts, with the skill's table`);
    found.push(...escapes(file, exceptions, used));
    for (const layer of own) found.push(...importViolations(layer, file), ...bannedUses(layer, file));
  }
  for (const exception of exceptions) {
    if (!used.has(exception)) found.push(`${exception.file}: the exception for '${exception.specifier}' is no longer needed; remove it`);
  }
  return found;
}

/** The folders a `*` pattern of SCANNED names, from the repository root. */
function foldersOf(root: string, pattern: string): string[] {
  const [top, , inner] = pattern.split('/');
  return readdirSync(join(root, top!), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${top}/${entry.name}/${inner}`)
    .filter((folder) => statSync(join(root, folder), { throwIfNoEntry: false })?.isDirectory());
}

/** The files the guard reads, from disk (so a file not yet committed is checked too). */
export function scannedFiles(root: string, patterns: readonly string[] = SCANNED): SourceFile[] {
  return patterns
    .flatMap((pattern) => foldersOf(root, pattern))
    .flatMap((folder) =>
      readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
        .map((file) => `${folder}/${file.split('\\').join('/')}`)
        .filter((path) => EXTENSIONS.test(path) && !path.split('/').includes('node_modules')),
    )
    .sort()
    .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
}
