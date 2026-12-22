import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Resolver, api, fos, route } from '../src/forge.js';
import * as app from '../src/index.js';

test('the Forge packages are usable once unwrapped', () => {
  assert.equal(typeof Resolver, 'function');
  assert.equal(typeof api.asUser, 'function');
  assert.equal(typeof api.asApp, 'function');
  assert.equal(typeof route, 'function');
  for (const method of ['createUploadUrl', 'createDownloadUrl']) assert.equal(typeof fos[method], 'function');
});

test('every function named in the manifest exists', () => {
  for (const name of ['handler', 'mayStart', 'blockedJobs', 'jobStatus', 'nearMisses']) assert.equal(typeof app[name], 'function');
});
