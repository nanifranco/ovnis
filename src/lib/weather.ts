import type { DayWeather } from '@/db/types'
export interface Place { name: string; lat: number; lon: number }
export interface Now { temp: number; feels: number; humidity: number; wind: number; code: number; rain: number; at: string }
/** One hour of the day, in the time of the city. */
export interface Hour { at: string; temp: number; feels: number; rain: number; code: number; day: boolean }
/** Used only when the device does not give its location. */
export const CDMX: Place = { name: 'Ciudad de México', lat: 19.43, lon: -99.13 }
export interface Forecast { now: Now; days: DayWeather[]; hours: Hour[]; fetchedAt: number; place: Place }
const J = async (u: string, signal?: AbortSignal) => { const r = await fetch(u, { signal }); if (!r.ok) throw new Error(`weather ${r.status}`); return r.json() }
export async function forecast(p: Place, signal?: AbortSignal): Promise<Forecast> {
  const d = await J(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,wind_speed_10m_max&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,is_day&timezone=auto&forecast_days=16`, signal)
  const c = d.current, D = d.daily, H = d.hourly
  return { place: p, fetchedAt: Date.now(), now: { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, rain: c.precipitation, at: c.time }, hours: (H?.time ?? []).slice(0, 24 * 7).map((at: string, i: number) => ({ at, temp: H.temperature_2m[i], feels: H.apparent_temperature[i], rain: H.precipitation_probability[i] ?? 0, code: H.weather_code[i], day: !!H.is_day[i] })).filter((x: Hour) => x.temp != null), days: D.time.map((date: string, i: number) => ({ date, tMax: D.temperature_2m_max[i], tMin: D.temperature_2m_min[i], feelsMax: D.apparent_temperature_max[i], feelsMin: D.apparent_temperature_min[i], rain: D.precipitation_probability_max[i] ?? 0, wind: D.wind_speed_10m_max[i], code: D.weather_code[i], source: 'forecast' as const })).filter((x: DayWeather) => x.tMax != null) }
}
export async function findPlaces(q: string, lang: string): Promise<(Place & { detail: string })[]> { const d = await J(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=${lang}&format=json`); return (d.results ?? []).map((r: any) => ({ name: r.name, lat: r.latitude, lon: r.longitude, detail: [r.admin1, r.country].filter(Boolean).join(', ') })) }
export const condition = (c?: number): string => (c == null ? '' : c === 0 ? 'Clear sky' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Overcast' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow' : 'Thunderstorm')
export const showTemp = (c: number, u: 'c' | 'f') => `${Math.round(u === 'f' ? c * 1.8 + 32 : c)}°`
/** Calendar season; without a known place it assumes the northern hemisphere. */
export const seasonNow = (lat = 1, m = new Date().getMonth()): string => ['winter', 'spring', 'summer', 'autumn'][(Math.floor(((m + 1) % 12) / 3) + (lat < 0 ? 2 : 0)) % 4]
/** What to take at a given hour, in plain words. */
export const advice = (h: Pick<Hour, 'feels' | 'rain'>): string[] => [h.feels < 12 ? 'Take a coat' : h.feels < 17 ? 'Take a light layer' : h.feels < 24 ? 'No jacket needed' : 'Wear something cool', ...(h.rain >= 45 ? ['Take an umbrella'] : [])]
const position = () => new Promise<GeolocationPosition>((ok, no) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { timeout: 12000, maximumAge: 9e5 }) : no(new Error('none'))))
/** Where the device is, rounded to about a kilometre before anything is sent, with the name of the city when it can be found. Undefined without permission. */
export async function whereAmI(lang: string): Promise<Place | undefined> {
  let p: GeolocationPosition; try { p = await position() } catch { return undefined } const lat = Number(p.coords.latitude.toFixed(2)), lon = Number(p.coords.longitude.toFixed(2)); let name = ''
  try { const d = await J(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${lang}`, AbortSignal.timeout(5000)); name = String(d.city || d.locality || d.principalSubdivision || '') } catch { /* the weather matters more than the name */ }
  return { name, lat, lon }
}
/** 24 hours from now, or the whole of another day. */
export const hoursOf = (f: Forecast, date: string): Hour[] => { const now = f.now.at.slice(0, 13); return date === now.slice(0, 10) ? f.hours.filter((h) => h.at.slice(0, 13) >= now).slice(0, 24) : f.hours.filter((h) => h.at.startsWith(date)) }
