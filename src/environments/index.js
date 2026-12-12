/** Environment registry. */
import { buildCastle } from './Castle.js';
import { buildRiot } from './Riot.js';
import { buildViking } from './Viking.js';

export const ENVIRONMENTS = { castle: buildCastle, riot: buildRiot, viking: buildViking };

export function buildEnvironment(id) {
  const build = ENVIRONMENTS[id] || buildCastle;
  return build();
}
