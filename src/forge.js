// Forge's packages are CommonJS. Imported from an ES module, their default export arrives one level
// deeper, as `module.default`. Unwrap it here so the rest of the app can use them normally.
import apiModule, { route } from '@forge/api';
import storeModule from '@forge/object-store';
import resolverModule from '@forge/resolver';

const unwrap = (module) => module.default ?? module;

export const api = unwrap(apiModule);
export const fos = unwrap(storeModule);
export const Resolver = unwrap(resolverModule);
export { route };
