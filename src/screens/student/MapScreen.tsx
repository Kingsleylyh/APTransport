import { Fragment, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { routes, stopById, stops, vehicleById, type Route } from '../../data'
import { useLive } from '../../live'
import { slotDeparture, slotLabel } from '../../logic/slots'
import { fmtEta, pointAt, routeKm, tripStates } from '../../logic/vehicles'
import { MIN } from '../../logic/time'

/** Arrow markers every 400 m showing the driving direction. */
function arrows(r: Route) {
  const out: { at: [number, number]; deg: number }[] = []
  for (let km = 0.2; km < routeKm(r) - 0.1; km += 0.4) {
    const [a, b] = pointAt(r, km), [c, d] = pointAt(r, km + 0.02)
    const deg = (Math.atan2((d - b) * Math.cos((a * Math.PI) / 180), c - a) * 180) / Math.PI
    out.push({ at: [a, b], deg })
  }
  return out
}
const arrowIcon = (deg: number, color: string) =>
  L.divIcon({ className: '', html: `<div class="arrow" style="transform:rotate(${deg - 90}deg);color:${color}">➤</div>`, iconSize: [14, 14] })
const vehicleIcon = (label: string, color: string) =>
  L.divIcon({ className: '', html: `<div class="veh" style="background:${color}">${label}</div>`, iconSize: [34, 22], iconAnchor: [17, 11] })

export default function MapScreen() {
  const { now, slots, clock } = useLive()
  const [stopId, setStopId] = useState('LRT')
  const routeArrows = useMemo(() => routes.map((r) => ({ r, a: arrows(r) })), [])
  const trips = tripStates(slots, now, clock?.slowdown)
  const moving = trips.filter((t) => t.status === 'enroute')

  const arriving = moving.filter((t) => routes.find((r) => r.id === t.routeId)!.to === stopId).sort((a, b) => a.etaMin - b.etaMin)
  const departing = slots
    .filter((s) => s.stopId === stopId && slotDeparture(s) >= now && slotDeparture(s) - now < 90 * MIN)
    .slice(0, 3)

  return (
    <div className="stack">
      <MapContainer center={[3.0572, 101.6965]} zoom={15} className="map" scrollWheelZoom>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
        {routeArrows.map(({ r, a }) => (
          <Fragment key={r.id}>
            <Polyline positions={r.path} pathOptions={{ color: r.color, weight: 5, opacity: 0.75 }} />
            {a.map((x, i) => <Marker key={i} position={x.at} icon={arrowIcon(x.deg, r.color)} interactive={false} />)}
          </Fragment>
        ))}
        {stops.map((s) => (
          <CircleMarker key={s.id} center={[s.lat, s.lng]} radius={stopId === s.id ? 11 : 8}
            pathOptions={{ color: '#111', fillColor: stopId === s.id ? '#facc15' : '#fff', fillOpacity: 1, weight: 3 }}
            eventHandlers={{ click: () => setStopId(s.id) }}>
            <Tooltip permanent direction="top" offset={[0, -8]}>{s.name}</Tooltip>
          </CircleMarker>
        ))}
        {moving.map((t) => (
          <Marker key={t.slotId + t.vehicleId} position={t.latlng}
            icon={vehicleIcon(t.vehicleId, routes.find((r) => r.id === t.routeId)!.color)} />
        ))}
      </MapContainer>

      <section className="card">
        <h2>{stopById(stopId).name}</h2>
        <p className="muted small">Tap a stop on the map to switch.</p>
        <h3>Arriving</h3>
        {arriving.length === 0 && <p className="muted">No shuttle on the way.</p>}
        {arriving.map((t) => (
          <div key={t.slotId + t.vehicleId} className="row">
            <span>{vehicleById(t.vehicleId).name} · {routes.find((r) => r.id === t.routeId)!.name}</span>
            <b className="big">{fmtEta(t.etaMin)}</b>
          </div>
        ))}
        <h3>Next departures</h3>
        {departing.length === 0 && <p className="muted">None in the next 90 min.</p>}
        {departing.map((s) => (
          <div key={s.id} className="row">
            <span>{slotLabel(s)} · {routes.find((r) => r.id === s.routeId)!.name}</span>
            <b className="big">{Math.max(0, Math.round((slotDeparture(s) - now) / MIN))} min</b>
          </div>
        ))}
      </section>
    </div>
  )
}
