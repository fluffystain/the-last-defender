import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPaths } from './check-paths.mjs';

test('all relative asset paths and imports resolve; no root-absolute paths', () => {
  assert.deepEqual(checkPaths('.'), []);
});
