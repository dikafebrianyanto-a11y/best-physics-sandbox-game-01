// materials.js — the materials a player builds with in Senja Yard.
//
// Each material carries its look (colors the renderer uses) and its feel
// (density, which sets a particle's mass, and how far a beam stretches
// before it snaps). Wood is light and warm, steel is heavy and strong,
// rope is light and only resists pulling, rubber bounces.
var SY = window.SY || (window.SY = {});

SY.MATERIALS = {
  wood: {
    label: 'Wood',
    fill: '#b07d4f',
    edge: '#7a5230',
    grain: '#8a5f36',
    density: 1.0,
    breakStretch: 1.35,
    cost: 1,
  },
  steel: {
    label: 'Steel',
    fill: '#9aa5b1',
    edge: '#5d6b7a',
    grain: '#7c8a99',
    density: 2.2,
    breakStretch: 1.12,
    cost: 2,
  },
  rope: {
    label: 'Rope',
    fill: '#c9a86a',
    edge: '#8f7440',
    grain: '#a8874f',
    density: 0.4,
    breakStretch: 1.6,
    cost: 1,
  },
  rubber: {
    label: 'Rubber',
    fill: '#3d405b',
    edge: '#23253a',
    grain: '#565a7d',
    density: 0.8,
    breakStretch: 1.5,
    cost: 1,
  },
  crate: {
    label: 'Crate',
    fill: '#c98f4e',
    edge: '#7a5230',
    grain: '#a9713a',
    density: 1.1,
    breakStretch: 1.3,
    cost: 1,
  },
};

/** Mass from a material and a rough size: bigger pieces weigh more. */
SY.massFor = function massFor(materialName, size) {
  const mat = SY.MATERIALS[materialName] || SY.MATERIALS.wood;
  return 1 / (mat.density * Math.max(0.2, size / 40));
};
