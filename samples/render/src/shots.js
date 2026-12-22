// Where each photo is taken from. Metres: x along the wall, y above the floor, z out from the wall.
// `light` scales the room lights, `exposure` is the phone's brightness, `noise` its sensor grain.

export const SHOTS = {
  mark: { eye: [0.1, 1.52, 2.15], look: [0.02, 1.35, 0.1], fov: 50, exposure: 1.9 },
  'check-left': { eye: [-0.52, 1.64, 1.85], look: [-0.06, 1.35, 0.1], fov: 52, exposure: 1.8, roll: 1.5 },
  'check-low': { eye: [0.55, 1.08, 1.95], look: [0.02, 1.36, 0.1], fov: 52, exposure: 2, roll: -1 },
  'check-dim': {
    eye: [0.34, 1.6, 2.4], look: [0.04, 1.33, 0.1], fov: 50, exposure: 2.6, noise: 11, roll: -2,
    light: { ceiling: 0.1, window: 0.45, lamp: 1.1 },
  },
  'check-side': { eye: [1.0, 1.6, 1.75], look: [0.05, 1.33, 0.1], fov: 52, exposure: 1.9 },
  'other-place': { place: 'otherRoom', eye: [0.1, 1.5, 2.1], look: [0, 1.3, 0.1], fov: 50, exposure: 1.9 },
};
