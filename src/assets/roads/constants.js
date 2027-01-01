/**
 * Shared dimensional constants for the modular Jakarta / YARSI road kit.
 * 1 unit = 1 meter.
 * Every major road tile snaps cleanly to a TILE_SIZE x TILE_SIZE grid.
 */
export const ROAD = {
  TILE_SIZE: 24,          // Standard grid tile (meters)
  ARTERIAL_WIDTH: 18,     // Total asphalt width for main arterial road (Jl. Letjend Suprapto)
  STANDARD_WIDTH: 12,     // Two-lane city/campus connector road width
  ALLEY_WIDTH: 6,         // Narrow gang/kosan road width (conblock paving)
  BUSWAY_LANE_WIDTH: 3.6, // Single dedicated TransJakarta lane width
  SIDEWALK_HEIGHT: 0.2,   // Raised curb height above asphalt (y = 0)
  ROAD_THICKNESS: 0.12,   // Slight slab thickness below y = 0 for clean underside
  CURB_WIDTH: 0.28,       // Width of Jakarta kanstin curb block
  MARKING_Y: 0.015,       // Slightly lifted y offset to prevent z-fighting
  TACTILE_WIDTH: 0.35,    // Yellow guiding block strip on sidewalk
};

export const COLORS = {
  ASPHALT_DARK: '#2c3035',
  ASPHALT_MID: '#363b42',
  ASPHALT_WORN: '#43413d',
  BUSWAY_LANE: '#4b2a2a',   // Subtle weathered terracotta-red tint for Busway lane
  SIDEWALK: '#a8a9a6',
  SIDEWALK_DARK: '#8b8d8a',
  CONBLOCK: '#8d8c87',
  YELLOW_LINE: '#f2c12e',
  WHITE_LINE: '#eceee9',
  KANSTIN_YELLOW: '#eab308',
  KANSTIN_BLACK: '#1e2024',
  KANSTIN_WHITE: '#e8e8e4',
  TERRACOTTA: '#9e4738',    // Inspired by Universitas YARSI main building & planter
  TERRACOTTA_DARK: '#773328',
  GRASS: '#4d7c3f',
  GRASS_DARK: '#3a6130',
  METAL_DARK: '#2e343b',
  METAL_GREY: '#6d757d',
  BARRIER_ORANGE: '#ea580c',
  BARRIER_CONCRETE: '#b6b8b3',
  SIGN_BLUE: '#1d4ed8',
  SIGN_RED: '#dc2626',
  SIGN_GREEN: '#15803d',
  TRANSJAKARTA_BLUE: '#0b4f8c',
};
