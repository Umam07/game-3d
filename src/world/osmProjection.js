/**
 * Equirectangular local-meter projection centered on Universitas YARSI.
 * 1 Three.js unit = 1 meter.
 */
export const OSM_ORIGIN = {
  lat: -6.166,
  lon: 106.871,
};

const DEG2RAD = Math.PI / 180;
const COS_LAT0 = Math.cos(OSM_ORIGIN.lat * DEG2RAD);
const METERS_PER_DEG_LON = 111320 * COS_LAT0;
const METERS_PER_DEG_LAT = 110540;

/**
 * Convert WGS84 [lon, lat] into local Three.js XZ meters.
 */
export function projectLonLat(lon, lat) {
  return {
    x: (lon - OSM_ORIGIN.lon) * METERS_PER_DEG_LON,
    z: -(lat - OSM_ORIGIN.lat) * METERS_PER_DEG_LAT,
  };
}

let cachedGeoJsonPromise = null;

/**
 * Load OpenStreetMap GeoJSON strictly from local static file (/data/yarsi.geojson).
 * Never calls Overpass/OSM APIs at runtime.
 */
export function loadYarsiGeoJson() {
  if (!cachedGeoJsonPromise) {
    cachedGeoJsonPromise = fetch('/data/yarsi.geojson').then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to load /data/yarsi.geojson (HTTP ${res.status})`);
      }
      return res.json();
    });
  }
  return cachedGeoJsonPromise;
}
