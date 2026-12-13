export interface GeoLocationResult {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  label: string;
  locality?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
}

export interface WorldwidePlaceSuggestion {
  id: string;
  label: string;
  detail: string;
  lat: number;
  lng: number;
  locality?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
}

export interface SharedLocationPayload {
  label: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export function buildOsmMapUrl(lat: number, lng: number): string {
  const safeLat = Number(lat.toFixed(5));
  const safeLng = Number(lng.toFixed(5));
  return `https://www.openstreetmap.org/?mlat=${safeLat}&mlon=${safeLng}#map=15/${safeLat}/${safeLng}`;
}

export function buildOsmEmbedUrl(lat: number, lng: number, delta = 0.012): string {
  const safeLat = Math.max(-85, Math.min(85, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));
  const left = Math.max(-180, safeLng - delta).toFixed(5);
  const bottom = Math.max(-85, safeLat - delta).toFixed(5);
  const right = Math.min(180, safeLng + delta).toFixed(5);
  const top = Math.min(85, safeLat + delta).toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${safeLat.toFixed(5)}%2C${safeLng.toFixed(5)}`;
}

export function buildOsmDirectionsUrl(lat: number, lng: number): string {
  const safeLat = Number(lat.toFixed(5));
  const safeLng = Number(lng.toFixed(5));
  return `https://www.openstreetmap.org/directions?to=${safeLat}%2C${safeLng}`;
}

export function computeHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m away`;
  }
  if (km < 10) {
    return `${km.toFixed(1)} km away`;
  }
  return `${Math.round(km)} km away`;
}

interface NominatimAddress {
  hamlet?: string;
  isolated_dwelling?: string;
  village?: string;
  neighbourhood?: string;
  quarter?: string;
  suburb?: string;
  city_district?: string;
  town?: string;
  city?: string;
  municipality?: string;
  island?: string;
  archipelago?: string;
  county?: string;
  state_district?: string;
  province?: string;
  state?: string;
  region?: string;
  country?: string;
  country_code?: string;
}

function formatGlobalAddressParts(addr: NominatimAddress, fallbackName?: string): {
  label: string;
  detail: string;
  locality?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
} {
  const locality =
    addr.village ||
    addr.hamlet ||
    addr.isolated_dwelling ||
    addr.neighbourhood ||
    addr.suburb ||
    addr.quarter ||
    addr.island ||
    addr.archipelago ||
    fallbackName;
  const city =
    addr.city ||
    addr.town ||
    addr.municipality ||
    addr.city_district ||
    addr.county ||
    addr.island;
  const state = addr.state || addr.province || addr.region || addr.state_district;
  const country = addr.country;

  const uniqueParts: string[] = [];
  for (const part of [locality, city, state, country]) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    if (!uniqueParts.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) {
      uniqueParts.push(trimmed);
    }
  }

  const compactParts = uniqueParts.length <= 3 ? uniqueParts : [uniqueParts[0], uniqueParts[1], uniqueParts[uniqueParts.length - 1]];
  const label = compactParts.join(', ').slice(0, 96) || 'Shared Location';
  const detail = uniqueParts.join(' · ').slice(0, 140);

  return {
    label,
    detail,
    locality,
    city: city || locality,
    state,
    country,
    countryCode: addr.country_code?.toUpperCase(),
  };
}

async function reverseGeocodeLabel(
  lat: number,
  lng: number
): Promise<{
  label: string;
  locality?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
}> {
  const fallback = `GPS ${lat.toFixed(3)}, ${lng.toFixed(3)}`;
  if (typeof fetch !== 'function') {
    return { label: fallback };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    );
    if (!res.ok) return { label: fallback };
    const data = (await res.json()) as {
      address?: NominatimAddress;
      name?: string;
    };
    const addr = data.address;
    if (!addr) return { label: fallback };
    const formatted = formatGlobalAddressParts(addr, data.name);
    return {
      label: formatted.label || fallback,
      locality: formatted.locality,
      city: formatted.city,
      state: formatted.state,
      country: formatted.country,
      countryCode: formatted.countryCode,
    };
  } catch {
    return { label: fallback };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Searches OpenStreetMap Nominatim globally across every country, island,
 * state, province, city, town, village, and neighborhood worldwide.
 */
export async function searchWorldwidePlaces(
  query: string,
  limit = 6
): Promise<WorldwidePlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2 || typeof fetch !== 'function') return [];

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      trimmed
    )}&addressdetails=1&limit=${Math.min(10, Math.max(1, limit))}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const items = (await res.json()) as {
      place_id?: number | string;
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      address?: NominatimAddress;
    }[];
    if (!Array.isArray(items)) return [];

    const results: WorldwidePlaceSuggestion[] = [];
    for (const item of items) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const addr = item.address || {};
      const formatted = formatGlobalAddressParts(addr, item.name);
      results.push({
        id: String(item.place_id ?? `${lat}_${lng}`),
        label: formatted.label || item.display_name || trimmed,
        detail: item.display_name || formatted.detail || formatted.label,
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        locality: formatted.locality,
        city: formatted.city,
        state: formatted.state,
        country: formatted.country,
        countryCode: formatted.countryCode,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function detectDeviceGpsLocation(options?: {
  highAccuracy?: boolean;
  coarsenForPrivacy?: boolean;
  resolveAddress?: boolean;
}): Promise<GeoLocationResult> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    throw new Error('Geolocation is not supported in this browser. Enter your city manually.');
  }

  const highAccuracy = options?.highAccuracy !== false;
  const coarsenForPrivacy = Boolean(options?.coarsenForPrivacy);
  const resolveAddress = options?.resolveAddress !== false;

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Location permission was denied. Enable GPS access in your browser settings or search any city, village, island, or country.'
            )
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              'GPS signal unavailable right now. Search any city, village, island, or state manually.'
            )
          );
        } else {
          reject(
            new Error(
              'GPS lookup timed out. Try again or search any city, village, island, or country manually.'
            )
          );
        }
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: highAccuracy ? 10000 : 7000,
        maximumAge: 60000,
      }
    );
  });

  const precision = coarsenForPrivacy ? 2 : 4;
  const lat = Number(position.coords.latitude.toFixed(precision));
  const lng = Number(position.coords.longitude.toFixed(precision));
  const accuracyMeters =
    typeof position.coords.accuracy === 'number' && Number.isFinite(position.coords.accuracy)
      ? Math.round(position.coords.accuracy)
      : undefined;

  if (!resolveAddress) {
    return {
      lat,
      lng,
      accuracyMeters,
      label: `GPS ${lat.toFixed(3)}, ${lng.toFixed(3)}`,
    };
  }

  const geo = await reverseGeocodeLabel(lat, lng);
  return {
    lat,
    lng,
    accuracyMeters,
    label: geo.label,
    locality: geo.locality,
    city: geo.city,
    state: geo.state,
    country: geo.country,
    countryCode: geo.countryCode,
  };
}

export function buildEncryptedLocationMessageText(loc: SharedLocationPayload): string {
  const safeLabel = loc.label.trim().slice(0, 96) || 'Shared Location';
  const safeLat = Number(loc.lat.toFixed(5));
  const safeLng = Number(loc.lng.toFixed(5));
  const accLine =
    typeof loc.accuracyMeters === 'number' && loc.accuracyMeters > 0
      ? ` (~${loc.accuracyMeters}m)`
      : '';
  return `📍 ${safeLabel}${accLine}\nCoordinates: ${safeLat}, ${safeLng}\nMap: ${buildOsmMapUrl(
    safeLat,
    safeLng
  )}`;
}

export function parseSharedLocationText(text: string): SharedLocationPayload | null {
  if (!text || !text.startsWith('📍 ')) return null;
  const lines = text.split('\n');
  if (lines.length < 2) return null;
  const headerRaw = lines[0].slice(2).trim();
  const label = headerRaw.replace(/\s*\(~\d+m\)\s*$/, '').trim();
  const coordMatch = /Coordinates:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(text);
  if (!coordMatch) return null;
  const lat = Number(coordMatch[1]);
  const lng = Number(coordMatch[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  const accMatch = /\(~(\d+)m\)/.exec(headerRaw);
  return {
    label: label || 'Shared Location',
    lat,
    lng,
    accuracyMeters: accMatch ? Number(accMatch[1]) : undefined,
  };
}
