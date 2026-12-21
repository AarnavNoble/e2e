const GAP = '[\\s\\p{Co}]+';

const MAX_FOLDED_RUN = 8;

const MAX_PATTERN_LENGTH = 16_384;

interface Expansion {
  readonly upper: readonly string[];
  readonly chars: readonly string[];
  readonly offset: number;
}

interface UpperCaseFolds {
  readonly expansions: ReadonlyMap<string, readonly string[]>;
  readonly byPoint: ReadonlyMap<string, readonly Expansion[]>;
  readonly sources: ReadonlyMap<string, readonly string[]>;
}

interface Segment {
  readonly start: number;
  readonly upper: string;
}

let folds: UpperCaseFolds | undefined;

function escapeLiteral(point: string): string {
  return point.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function escapeMember(point: string): string {
  return point.replace(/[\\\][^-]/g, '\\$&');
}

function upperCaseFolds(): UpperCaseFolds {
  if (folds !== undefined) return folds;
  const expansions = new Map<string, string[]>();
  const sources = new Map<string, string[]>();
  for (let code = 0; code <= 0xffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const char = String.fromCharCode(code);
    const upper = char.toUpperCase();
    if (upper === char) continue;
    if ([...upper].length > 1) expansions.set(upper, [...(expansions.get(upper) ?? []), char]);
    else sources.set(upper, [...(sources.get(upper) ?? []), char]);
  }
  const byPoint = new Map<string, Expansion[]>();
  for (const [joined, chars] of expansions) {
    const upper = [...joined];
    upper.forEach((point, offset) => byPoint.set(point, [...(byPoint.get(point) ?? []), { upper, chars, offset }]));
  }
  folds = { expansions, byPoint, sources };
  return folds;
}

function sourcesOf(point: string, sources: ReadonlyMap<string, readonly string[]>): readonly string[] {
  const lower = point.toLowerCase();
  return [point, lower, ...(sources.get(point) ?? [])].filter((char) => [...char].length === 1 && char.toUpperCase() === point);
}

function wordPattern(word: string, first: boolean, last: boolean): string {
  const { expansions, byPoint, sources } = upperCaseFolds();
  const segments: Segment[] = [];
  const points: string[] = [];
  for (const char of word) {
    const upper = char.toUpperCase();
    segments.push({ start: points.length, upper });
    points.push(...upper);
  }
  const steps = points.map(() => new Map<number, Set<string>>());
  const step = (from: number, to: number, member: string): void => {
    const targets = steps[from]!;
    const members = targets.get(to) ?? new Set<string>();
    members.add(member);
    targets.set(to, members);
  };
  points.forEach((point, index) => {
    for (const source of sourcesOf(point, sources)) step(index, index + 1, source);
  });
  points.forEach((point, start) => {
    for (const { upper, chars, offset } of byPoint.get(point) ?? []) {
      if (offset > 0 && !(start === 0 && first)) continue;
      for (let length = 1; offset + length <= upper.length && start + length <= points.length; length++) {
        if (upper[offset + length - 1] !== points[start + length - 1]) break;
        if (offset + length === upper.length || (last && start + length === points.length)) for (const char of chars) step(start, start + length, char);
      }
    }
  });
  const spanned = points.map(() => false);
  steps.forEach((targets, from) => {
    for (const to of targets.keys()) for (let inside = from + 1; inside < to; inside++) spanned[inside] = true;
  });
  const cuts = [0, ...points.flatMap((_, index) => (index > 0 && !spanned[index] ? [index] : [])), points.length];
  let pattern = '';
  let cursor = 0;
  for (let index = 1; index < cuts.length; index++) {
    const from = cuts[index - 1]!;
    const to = cuts[index]!;
    const begin = cursor;
    while (cursor < segments.length && segments[cursor]!.start < to) cursor++;
    pattern += to - from <= MAX_FOLDED_RUN ? runPattern(steps, from, to) : segments.slice(begin, cursor).map((segment) => segmentPattern(segment, steps, expansions)).join('');
  }
  return pattern;
}

function segmentPattern(segment: Segment, steps: readonly ReadonlyMap<number, ReadonlySet<string>>[], expansions: ReadonlyMap<string, readonly string[]>): string {
  const length = [...segment.upper].length;
  const letters = Array.from({ length }, (_, index) => atomOf(steps[segment.start + index]!.get(segment.start + index + 1)!)).join('');
  const folded = expansions.get(segment.upper);
  return folded === undefined ? letters : `(?:${letters}|${atomOf(new Set(folded))})`;
}

function atomOf(members: ReadonlySet<string>): string {
  const [only] = members;
  return members.size === 1 && only !== undefined ? escapeLiteral(only) : `[${[...members].map(escapeMember).join('')}]`;
}

function runPattern(steps: readonly ReadonlyMap<number, ReadonlySet<string>>[], from: number, to: number): string {
  const tail = (at: number): string => {
    if (at === to) return '';
    const branches = [...steps[at]!].map(([target, members]) => atomOf(members) + tail(target));
    return branches.length === 1 ? branches[0]! : `(?:${branches.join('|')})`;
  };
  return tail(from);
}

export function upperCaseNamePattern(name: string): RegExp | undefined {
  const words = name.replace(/[\u200b\u00ad]/g, '').trim().split(/\s+/u);
  const body = words.map((word, index) => wordPattern(word, index === 0, index === words.length - 1)).join(GAP);
  return body.length > MAX_PATTERN_LENGTH ? undefined : new RegExp(body, 'u');
}
