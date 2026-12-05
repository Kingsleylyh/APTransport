import routesJson from './routes.json'
import stopsJson from './stops.json'
import vehiclesJson from './vehicles.json'
import timetableJson from './timetable.json'
import historyJson from './history.json'

export type Stop = { id: string; name: string; lat: number; lng: number }
export type Route = { id: string; name: string; from: string; to: string; color: string; roads: string; slowStretchKm?: number[]; path: [number, number][] }
export type Vehicle = { id: string; name: string; type: 'bus' | 'van'; seats: number }

export const stops = stopsJson as Stop[]
export const routes = routesJson as Route[]
export const vehicles = vehiclesJson as Vehicle[]
export const timetable = timetableJson as {
  peakWindows: { from: string; to: string; minutes: number }
  routes: Record<string, { vehicleIds: string[]; departures: string[] }>
}
/** slots[`${routeId}_${HHmm}`][week 0=oldest..4=last][dow 0=Mon..4=Fri] = demand */
export const history = historyJson as { slots: Record<string, number[][]> }

export const stopById = (id: string) => stops.find((s) => s.id === id)!
export const routeById = (id: string) => routes.find((r) => r.id === id)!
export const vehicleById = (id: string) => vehicles.find((v) => v.id === id)!
