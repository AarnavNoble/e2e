import { CollectionError } from '@e2e-dev/core/lib/internal/errors';
import { didYouMean } from '@e2e-dev/core/lib/internal/suggest';
import type { ResolvedConfig } from '../config/project.ts';
import type { CollectedTest } from './collect.ts';
import { groupChain } from './registry.ts';

export interface ConfiguredNames {
  readonly pin: readonly string[] | undefined;
  readonly targets: readonly string[] | undefined;
}

export function configuredNames(test: CollectedTest, config: ResolvedConfig): ConfiguredNames {
  let pin: readonly string[] | undefined;
  let targets: readonly string[] | undefined;
  for (const layer of [...groupChain(test.group).map((group) => group.options), test.options]) {
    if (layer.targets !== undefined) targets = layer.targets;
    if (layer.agent !== undefined) pin = typeof layer.agent === 'string' ? [layer.agent] : layer.agent;
  }

  for (const name of pin ?? []) {
    if (config.agents.has(name)) continue;
    throw new CollectionError(
      `test "${test.titlePath.join(' > ')}" in ${test.file} names agent "${name}", which agents does not define; configured: ${[...config.agents.keys()].join(', ')}${didYouMean(name, [...config.agents.keys()])}`,
    );
  }

  const targetNames = config.targets.map((target) => target.name);
  for (const name of targets ?? []) {
    if (targetNames.includes(name)) continue;
    throw new CollectionError(
      `test "${test.titlePath.join(' > ')}" in ${test.file} names target "${name}", which targets does not define; configured: ${targetNames.join(', ')}${didYouMean(name, targetNames)}`,
    );
  }

  return { pin, targets };
}
