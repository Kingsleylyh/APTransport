import { Fragment, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { routeById, routes, stops, vehicleById, type Route } from '../../data'
import { useLive } from '../../live'
import { slotDeparture, slotLabel } from '../../logic/slots'
import { fmtEta, pointAt, routeKm, tripStates } from '../../logic/vehicles'
import { MIN } from '../../logic/time'
import { EmptyState, Icon, iconSvg } from '../../ui'

/** Arrow markers every 400 m showing the driving direction. */
function arrows(r: Route) {
  const out: { at: [number, number]; deg: number }[] = []
  for (let km = 0.2; km < routeKm(r) - 0.1; km += 0.4) {
    const [a, b] = pointAt(r, km), [c, d] = pointAt(r, km + 0.02)
    out.push({ at: [a, b], deg: (Math.atan2((d - b) * Math.cos((a * Math.PI) / 180), c - a) * 180) / Math.PI })
  }
  return out
}
const arrowIcon = (deg: number, color: string) =>
  L.divIcon({ className: '', html: `<svg class="arrow" viewBox="0 0 10 10" style="transform:rotate(${deg}deg)"><path d="M5 0 10 10 5 7.5 0 10Z" fill="${color}" stroke="#fff" stroke-width="1"/></svg>`, iconSize: [14, 14] })
const vehicleIcon = (label: string, color: string) =>
  L.divIcon({ className: '', html: `<div class="veh" style="background:${color}">${iconSvg('bus', 14)}${label}</div>`, iconSize: [52, 26], iconAnchor: [26, 13] })

export default function MapScreen() {
  const { now, slots, clock } = useLive()
  const [stopId, setStopId] = useState('LRT')
  const routeArrows = useMemo(() => routes.map((r) => ({ r, a: arrows(r) })), [])
  const moving = tripStates(slots, now, clock?.slowdown).filter((t) => t.status === 'enroute')

  const arriving = moving.filter((t) => routeById(t.routeId).to === stopId).sort((a, b) => a.etaMin - b.etaMin)
  const departing = slots.filter((s) => s.stopId === stopId && slotDeparture(s) >= now && slotDeparture(s) - now < 90 * MIN).slice(0, 3)

  return (
    <div className="stack">
      <div className="seg" role="group" aria-label="Choose stop">
        {stops.map((s) => (
          <button key={s.id} className={s.id === stopId ? 'on' : ''} aria-pressed={s.id === stopId} onClick={() => setStopId(s.id)}>
            <Icon name="pin" size={16} />{s.name}
          </button>
        ))}
      </div>

      <div className="map-wrap">
        <MapContainer center={[3.0572, 101.6965]} zoom={15} className="map" scrollWheelZoom={false}>
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
          {routeArrows.map(({ r, a }) => (
            <Fragment key={r.id}>
              <Polyline positions={r.path} pathOptions={{ color: r.color, weight: 5, opacity: 0.8 }} />
              {a.map((x, i) => <Marker key={i} position={x.at} icon={arrowIcon(x.deg, r.color)} interactive={false} />)}
            </Fragment>
          ))}
          {stops.map((s) => (
            <CircleMarker key={s.id} center={[s.lat, s.lng]} radius={stopId === s.id ? 11 : 8}
              pathOptions={{ color: '#1f2937', fillColor: stopId === s.id ? '#2a83ff' : '#fff', fillOpacity: 1, weight: 3 }}
              eventHandlers={{ click: () => setStopId(s.id) }}>
              <Tooltip permanent direction="top" offset={[0, -8]}>{s.name}</Tooltip>
            </CircleMarker>
          ))}
          {moving.map((t) => (
            <Marker key={t.slotId + t.vehicleId} position={t.latlng} icon={vehicleIcon(t.vehicleId, routeById(t.routeId).color)}
              title={`${vehicleById(t.vehicleId).name}, ${routeById(t.routeId).name}`} />
          ))}
        </MapContainer>
        <div className="legend">
          {routes.map((r) => <span key={r.id}><i style={{ background: r.color }} />{r.name}</span>)}
        </div>
      </div>

      <section className="card">
        <h2 className="section-title">Arriving at {stops.find((s) => s.id === stopId)!.name}</h2>
        {arriving.length === 0
          ? <p className="muted small">No shuttle on the way right now.</p>
          : arriving.map((t) => (
            <div key={t.slotId + t.vehicleId} className="list-row">
              <span className="avatar" style={{ background: routeById(t.routeId).color }}><Icon name="bus" size={18} /></span>
              <span className="grow"><b>{vehicleById(t.vehicleId).name}</b><span className="muted small block">{routeById(t.routeId).name}</span></span>
              <span className="eta">{fmtEta(t.etaMin)}</span>
            </div>
          ))}
      </section>

      <section className="card">
        <h2 className="section-title">Departing from here</h2>
        {departing.length === 0
          ? <EmptyState icon="clock" title="No departures in the next 90 min" />
          : departing.map((s) => {
            const mins = Math.max(0, Math.round((slotDeparture(s) - now) / MIN))
            return (
              <div key={s.id} className="list-row">
                <span className="avatar soft"><Icon name="clock" size={18} /></span>
                <span className="grow"><b>{slotLabel(s)}</b><span className="muted small block">{routeById(s.routeId).name}</span></span>
                <span className="eta">{mins < 1 ? 'Now' : `${mins} min`}</span>
              </div>
            )
          })}
      </section>
    </div>
  )
}
