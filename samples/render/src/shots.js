// Where each photo is taken from. Metres: x along the wall, y above the floor, z out from the wall.
// `light` scales the room lights, `exposure` is the phone's brightness, `noise` its sensor grain.

export const SHOTS = {
  mark: { eye: [0.02, 1.54, 2.75], look: [0.0, 1.3, 0.1], fov: 50, exposure: 1.9 },
  'check-left': { eye: [-0.42, 1.66, 2.5], look: [-0.06, 1.32, 0.1], fov: 52, exposure: 1.8, roll: 1.5 },
  'check-low': { eye: [0.3, 1.2, 2.55], look: [0.02, 1.32, 0.1], fov: 52, exposure: 2, roll: -1 },
  'check-dim': {
    eye: [0.24, 1.62, 2.95], look: [0.04, 1.3, 0.1], fov: 50, exposure: 2.6, noise: 11, roll: -2,
    light: { ceiling: 0.1, window: 0.45, lamp: 1.1 },
  },
  'check-side': { eye: [1.05, 1.6, 2.3], look: [0.05, 1.32, 0.1], fov: 52, exposure: 1.9 },
  'other-place': { place: 'otherRoom', eye: [0.1, 1.5, 2.6], look: [0, 1.28, 0.1], fov: 50, exposure: 1.9 },
};
