// TUMBLEYARD — material definitions. Density is relative (mass per area).
// breakImpulse is an approach speed in px/s: a wood plank snaps when hit
// harder than ~900 px/s; glass shatters above ~420 px/s (see physics.js).
export const MATERIALS = {
  wood:   { density: 0.9, restitution: 0.15, friction: 0.6,  breakable: true,  breakImpulse: 550,  color: '#c98f4a', dark: '#a06f33', label: 'Wood' },
  metal:  { density: 2.4, restitution: 0.25, friction: 0.35, breakable: false, color: '#9aa7b5', dark: '#6e7b8a', label: 'Metal' },
  stone:  { density: 2.0, restitution: 0.05, friction: 0.9,  breakable: false, color: '#8d8d94', dark: '#66666d', label: 'Stone' },
  rubber: { density: 0.7, restitution: 0.85, friction: 0.8,  breakable: false, color: '#e05252', dark: '#a83232', label: 'Rubber' },
  glass:  { density: 1.1, restitution: 0.1,  friction: 0.2,  breakable: false, shatter: true, color: '#bfe6f5', dark: '#7fb8d4', label: 'Glass' },
  bomb:   { density: 1.0, restitution: 0.1,  friction: 0.5,  breakable: false, color: '#2b2b33', dark: '#111116', label: 'Bomb' },
};
export const MATERIAL_ORDER = ['wood', 'metal', 'stone', 'rubber', 'glass'];

export function bodyProps(material) {
  const m = MATERIALS[material] || MATERIALS.wood;
  return {
    density: m.density, restitution: m.restitution, friction: m.friction,
    breakable: !!m.breakable, breakImpulse: m.breakImpulse ?? Infinity,
    color: m.color,
  };
}
