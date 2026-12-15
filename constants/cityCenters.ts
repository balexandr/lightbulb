import { Region } from '@/constants/newsConfig';

// Where each city's events are looked for: its downtown, and how far out
// the metro's big venues reach. Spread-out metros get a wider circle.
export interface CityCenter {
  lat: number;
  lng: number;
  miles: number;
}

export const CITY_CENTERS: Partial<Record<Region, CityCenter>> = {
  philadelphia: { lat: 39.9526, lng: -75.1652, miles: 20 },
  'new-york': { lat: 40.7549, lng: -73.984, miles: 15 },
  'los-angeles': { lat: 34.0522, lng: -118.2437, miles: 30 },
  chicago: { lat: 41.8781, lng: -87.6298, miles: 20 },
  'bay-area': { lat: 37.7749, lng: -122.4194, miles: 40 },
  'washington-dc': { lat: 38.9072, lng: -77.0369, miles: 20 },
  phoenix: { lat: 33.4484, lng: -112.074, miles: 30 },
  'san-diego': { lat: 32.7157, lng: -117.1611, miles: 25 },
  houston: { lat: 29.7604, lng: -95.3698, miles: 30 },
  dallas: { lat: 32.7767, lng: -96.797, miles: 35 },
  austin: { lat: 30.2672, lng: -97.7431, miles: 25 },
  'san-antonio': { lat: 29.4241, lng: -98.4936, miles: 25 },
  detroit: { lat: 42.3314, lng: -83.0458, miles: 25 },
  minneapolis: { lat: 44.9778, lng: -93.265, miles: 25 },
  'las-vegas': { lat: 36.1147, lng: -115.1728, miles: 20 },
  nashville: { lat: 36.1627, lng: -86.7816, miles: 25 },
  cleveland: { lat: 41.4993, lng: -81.6944, miles: 25 },
  'new-orleans': { lat: 29.9511, lng: -90.0715, miles: 20 },
  indianapolis: { lat: 39.7684, lng: -86.1581, miles: 25 },
  columbus: { lat: 39.9612, lng: -82.9988, miles: 25 },
  miami: { lat: 25.7617, lng: -80.1918, miles: 25 },
  milwaukee: { lat: 43.0389, lng: -87.9065, miles: 25 },
  charlotte: { lat: 35.2271, lng: -80.8431, miles: 25 },
  'kansas-city': { lat: 39.0997, lng: -94.5786, miles: 25 },
  boston: { lat: 42.3601, lng: -71.0589, miles: 20 },
  atlanta: { lat: 33.749, lng: -84.388, miles: 25 },
  seattle: { lat: 47.6062, lng: -122.3321, miles: 25 },
  denver: { lat: 39.7392, lng: -104.9903, miles: 25 },
  pittsburgh: { lat: 40.4406, lng: -79.9959, miles: 25 },
  baltimore: { lat: 39.2904, lng: -76.6122, miles: 20 },
  cincinnati: { lat: 39.1031, lng: -84.512, miles: 25 },
  tampa: { lat: 27.9506, lng: -82.4572, miles: 30 },
  orlando: { lat: 28.5384, lng: -81.3789, miles: 30 },
  buffalo: { lat: 42.8864, lng: -78.8784, miles: 25 },
  portland: { lat: 45.5152, lng: -122.6784, miles: 25 },
  sacramento: { lat: 38.5816, lng: -121.4944, miles: 25 },
  'st-louis': { lat: 38.627, lng: -90.1994, miles: 25 },
  'salt-lake-city': { lat: 40.7608, lng: -111.891, miles: 30 },
  memphis: { lat: 35.1495, lng: -90.049, miles: 25 },
  'oklahoma-city': { lat: 35.4676, lng: -97.5164, miles: 25 },
  jacksonville: { lat: 30.3322, lng: -81.6557, miles: 25 },
  raleigh: { lat: 35.8992, lng: -78.8636, miles: 30 },
};
