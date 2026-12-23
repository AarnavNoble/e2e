import { types } from 'node:util';

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

export function arrayBufferEquality(actual: unknown, expected: unknown): boolean | undefined {
  try {
    if (types.isArrayBuffer(actual) && types.isArrayBuffer(expected)) {
      return sameBytes(new Uint8Array(actual), new Uint8Array(expected));
    }
    if (types.isDataView(actual) && types.isDataView(expected)) {
      return sameBytes(
        new Uint8Array(actual.buffer, actual.byteOffset, actual.byteLength),
        new Uint8Array(expected.buffer, expected.byteOffset, expected.byteLength),
      );
    }
  } catch {
    return actual === expected;
  }
  return undefined;
}
