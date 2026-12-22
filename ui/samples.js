// Sample photos for trying the app without equipment nearby. They go through the same comparison, the
// same server rules and the same start rule as real photos. Loaded only when somebody asks for them.
import scene from '../samples/scene.json';
import dim from '../samples/check-dim.jpg';
import mark from '../samples/mark.jpg';
import other from '../samples/other-place.jpg';
import { fromFile } from './photo.js';

const photo = (bytes) => fromFile(new Blob([bytes], { type: 'image/jpeg' }));
const points = scene.checks.find((c) => c.file === 'check-dim.jpg');

export const spot = scene.mark.spot;
export const wrongAim = points.wrong;
export const markPhoto = () => photo(mark);
export const workerPhoto = () => photo(dim);
export const otherRoom = () => photo(other);
