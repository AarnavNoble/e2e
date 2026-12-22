import type { Engine } from '../engine/index.ts';
import { ConfigurationError } from '../internal/errors.ts';
import { describeValue } from './validate.ts';

export interface ResolvedTarget {
  readonly name: string;
  readonly platform: string;
  /** The engine that drives the target, as the config declared it. */
  readonly engine: Engine;
  /** The one the target or `launch()` sets, else the engine's. */
  readonly appIdentity: string;
  readonly environment: 'test' | 'staging' | 'production';
  readonly unreachableHint?: string;
}

export function resolveTargetIdentity(
  engine: Engine,
  projectRoot: string,
  { appIdentity: declared, environment = 'test' }: { appIdentity?: string | undefined; environment?: ResolvedTarget['environment'] | undefined },
  name?: string,
): Pick<ResolvedTarget, 'appIdentity' | 'environment'> {
  const where = name === undefined ? 'launch' : `target "${name}"`;
  if (declared !== undefined && (typeof declared !== 'string' || declared.trim() === '')) {
    throw new ConfigurationError('INVALID_CONFIG', `${where} appIdentity must be a non-empty string`);
  }
  if (environment !== 'test' && environment !== 'staging' && environment !== 'production') {
    const allowed = name === undefined ? 'test, staging or production' : `one of test, staging, production, got ${describeValue(environment)}`;
    throw new ConfigurationError('INVALID_CONFIG', `${where} environment must be ${allowed}`);
  }
  if (declared !== undefined) return { appIdentity: declared, environment };
  const appIdentity: unknown = engine.appIdentity({ projectRoot });
  if (typeof appIdentity !== 'string' || appIdentity.trim() === '') {
    throw new ConfigurationError('INVALID_CONFIG', `${where} engine "${engine.name}": appIdentity() must return a non-empty string`);
  }
  return { appIdentity, environment };
}

export const TARGET_NAME_PATTERN = /^(?!\.+$)[A-Za-z0-9_.-]+$/;

export function targetName(target: { readonly name?: unknown }, platform: string): unknown {
  return target.name === undefined ? platform : target.name;
}
