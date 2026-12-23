const CAPITALIZED_NAME = /(?<![\w$])[A-Z][\w$]*/g;

export function withOwnBuiltins(source: string): string {
  const names = [...new Set(source.match(CAPITALIZED_NAME))];
  return `((${names.join(', ')}) => (${source}))(${names.map((name) => `globalThis.${name}`).join(', ')})`;
}
