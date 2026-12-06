import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT } from "./theme";

const SLOTS = [
  { t: "4:30 pm", seats: 21 },
  { t: "4:45 pm", seats: 9 },
  { t: "5:00 pm", seats: 14 },
  { t: "5:15 pm", seats: 8 },
  { t: "5:30 pm", seats: 0 },
  { t: "5:45 pm", seats: 12 },
  { t: "6:00 pm", seats: 30 },
  { t: "6:15 pm", seats: 33 },
];
const ROW = 190;
const PICK = 5; // 5:45 pm
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Visual-only QR (SPEC: the ticket QR is visual only), deterministic so every render matches.
const Qr: React.FC<{ size: number }> = ({ size }) => {
  const n = 25;
  const cell = size / n;
  const finder = (x: number, y: number) =>
    [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => {
      const dx = x - fx, dy = y - fy;
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
      return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    });
  const inFinderZone = (x: number, y: number) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  const cells: React.ReactNode[] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const on = inFinderZone(x, y) ? finder(x, y) : (((x * 73856093) ^ (y * 19349663)) >>> 0) % 7 < 3;
      if (on) cells.push(<rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill={C.ink} />);
    }
  return <svg width={size} height={size}>{cells}</svg>;
};

// The phone's screen content; used full-size in PhoneShot and rendered alone as a Blender texture.
export const PhoneScreen: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scroll = interpolate(frame, [15, 75], [0, ROW * 3.2], { ...clamp, easing: Easing.out(Easing.cubic) });
  const tap = spring({ frame: frame - 85, fps, config: { damping: 12 } });
  const press = interpolate(frame, [85, 90, 96], [1, 0.9, 1], clamp);
  const clean = interpolate(frame, [98, 110], [1, 0], clamp);
  const pop = spring({ frame: frame - 110, fps, config: { damping: 15 } });

  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, color: C.ink, overflow: "hidden" }}>
      <div style={{ opacity: clean, transform: `scale(${0.96 + 0.04 * clean})`, height: "100%", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "90px 48px 24px", background: C.white, borderBottom: `2px solid ${C.line}`, position: "relative", zIndex: 1 }}>
          <div style={{ fontSize: 34, color: C.muted, fontWeight: 600 }}>APTransport</div>
          <div style={{ fontSize: 52, fontWeight: 800, marginTop: 6 }}>Book a seat</div>
          <div style={{ display: "inline-block", marginTop: 18, padding: "10px 22px", borderRadius: 40, background: "#E8EEFF", color: C.blue, fontSize: 30, fontWeight: 700 }}>
            LRT Bukit Jalil → APU · Today
          </div>
        </div>
        <div style={{ flex: 1, overflow: "hidden" }}>
        <div style={{ transform: `translateY(${-scroll}px)`, padding: "16px 32px" }}>
          {SLOTS.map((s, i) => {
            const full = s.seats === 0;
            return (
              <div key={s.t} style={{ height: ROW - 24, marginBottom: 24, background: C.white, borderRadius: 32, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 36px", opacity: full ? 0.5 : 1, boxShadow: "0 4px 16px rgba(20,24,38,0.06)" }}>
                <div>
                  <div style={{ fontSize: 56, fontWeight: 800 }}>{s.t}</div>
                  <div style={{ fontSize: 30, color: C.muted, marginTop: 4 }}>{full ? "Full" : `${s.seats} seats left`}</div>
                </div>
                <div style={{ position: "relative", padding: "22px 42px", borderRadius: 26, fontSize: 34, fontWeight: 800, background: full ? C.line : C.blue, color: full ? C.muted : C.white, transform: i === PICK ? `scale(${press})` : undefined }}>
                  {full ? "Full" : "Book"}
                  {i === PICK && frame >= 85 && (
                    <div style={{ position: "absolute", left: "50%", top: "50%", width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: 60, border: `6px solid ${C.white}`, opacity: 1 - tap, transform: `scale(${0.4 + tap})` }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {frame >= 110 && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", background: `rgba(20,24,38,${0.35 * pop})` }}>
          <div style={{ width: 640, background: C.white, borderRadius: 48, overflow: "hidden", transform: `translateY(${(1 - pop) * 400}px)`, opacity: pop, boxShadow: "0 20px 60px rgba(0,0,0,0.25)" }}>
            <div style={{ background: C.blue, color: C.white, textAlign: "center", padding: "56px 0 48px" }}>
              <div style={{ fontSize: 34, fontWeight: 600, opacity: 0.85 }}>Seat booked ✓</div>
              <div style={{ fontSize: 132, fontWeight: 800, lineHeight: 1.1, marginTop: 8 }}>5:45 PM</div>
              <div style={{ fontSize: 30, opacity: 0.85, marginTop: 8 }}>LRT Bukit Jalil → APU</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "48px 0 56px" }}>
              <Qr size={380} />
              <div style={{ fontSize: 30, color: C.muted, marginTop: 24 }}>Scan when you board</div>
            </div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// Shot 3: the phone fills the 16:9 frame (the push-in from the 3D shot lands here).
export const PhoneShot: React.FC = () => {
  const frame = useCurrentFrame();
  const settle = interpolate(frame, [0, 20], [1.15, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#2A2350,#151229)", justifyContent: "center", alignItems: "center" }}>
      {/* screen keeps PhoneScreen's 780:1688 ratio: 450 x 974 */}
      <div style={{ width: 482, height: 1006, borderRadius: 64, background: "#0E0F14", padding: 16, transform: `scale(${settle})`, boxShadow: "0 30px 80px rgba(0,0,0,0.5)" }}>
        <div style={{ width: 450, height: 974, borderRadius: 50, overflow: "hidden", position: "relative" }}>
          <div style={{ width: 780, height: 1688, transform: `scale(${450 / 780})`, transformOrigin: "top left" }}>
            <PhoneScreen />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
