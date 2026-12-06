import React from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Intro } from "./Intro";
import { PhoneShot } from "./Phone";
import { C, FONT } from "./theme";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Shot list: [id, length in frames]; shots start back to back.
// Clip sources are the Blender renders in public/shots (shot5 trims its first 17 frames).
const SHOTS = [
  ["intro", 100], // the intro keeps playing PUSH frames under the slide to mamak1
  ["mamak1", 90],
  ["phone", 165],
  ["mamak2", 130],
  ["busstop", 110],
  ["bus", 225],
  ["end", 80],
] as const;
const START: Record<string, number> = {};
let acc = 0;
for (const [id, len] of SHOTS) { START[id] = acc; acc += len; }
export const FINAL_FRAMES = acc;

const Clip: React.FC<{ src: string; from?: number }> = ({ src, from = 0 }) => (
  <OffthreadVideo src={staticFile(`shots/${src}`)} startFrom={from} muted style={{ width: "100%", height: "100%" }} />
);

// Shot 1 → 2: mamak slides in from the right while the intro drifts left (parallax push).
const PUSH = 24;
const push = (f: number) => interpolate(f, [0, PUSH], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
const PushOut: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const p = push(useCurrentFrame() - at);
  return <AbsoluteFill style={{ transform: `translateX(${-30 * p}%)`, filter: `brightness(${1 - 0.5 * p})` }}>{children}</AbsoluteFill>;
};
const PushIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const p = push(useCurrentFrame());
  return <AbsoluteFill style={{ transform: `translateX(${100 * (1 - p)}%)`, boxShadow: "-30px 0 60px rgba(0,0,0,0.45)" }}>{children}</AbsoluteFill>;
};

// Short fade-from-white flash for cuts that should feel like a "jump".
const Flash: React.FC<{ dur?: number }> = ({ dur = 8 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ background: "white", opacity: interpolate(f, [0, dur], [0.6, 0], clamp) }} />;
};

const IntroOverBg: React.FC = () => (
  <AbsoluteFill>
    <Clip src="shot1.mp4" />
    <AbsoluteFill style={{ background: "rgba(20,16,45,0.55)" }} />
    <Intro transparent />
  </AbsoluteFill>
);

// Mamak push-in ends by zooming into the phone (lands on PhoneShot).
const Mamak1: React.FC = () => {
  const f = useCurrentFrame();
  const z = interpolate(f, [70, 90], [1, 1.6], { ...clamp, easing: Easing.in(Easing.cubic) });
  const o = interpolate(f, [78, 90], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ transform: `scale(${z})`, transformOrigin: "36% 52%", opacity: o, background: "#151229" }}>
      <Clip src="mamak.mp4" />
    </AbsoluteFill>
  );
};

const Caption: React.FC<{ text: string; at?: number }> = ({ text, at = 0 }) => {
  const f = useCurrentFrame() - at;
  const o = interpolate(f, [0, 12], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 90 }}>
      <div style={{ opacity: o, transform: `translateY(${(1 - o) * 20}px)`, fontFamily: FONT, fontSize: 58, fontWeight: 800, color: C.white, background: "rgba(20,24,38,0.6)", padding: "18px 40px", borderRadius: 24 }}>
        {text}
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC = () => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 15], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#2A2350,#151229)", justifyContent: "center", alignItems: "center", fontFamily: FONT, color: C.white, opacity: o }}>
      {/* logo has a black background; "screen" drops the black onto the gradient */}
      <Img src={staticFile("logo.png")} style={{ height: 320, mixBlendMode: "screen" }} />
      <div style={{ fontSize: 64, fontWeight: 800, marginTop: 8 }}>APTransport</div>
      <div style={{ fontSize: 44, marginTop: 16, opacity: 0.85 }}>Book. Scan. Ride.</div>
    </AbsoluteFill>
  );
};

const Sfx: React.FC<{ at: number; src: string; volume?: number }> = ({ at, src, volume = 1 }) => (
  <Sequence from={at} layout="none"><Audio src={staticFile(`sfx/${src}`)} volume={volume} /></Sequence>
);

export const Final: React.FC = () => {
  const s = START;
  return (
    <AbsoluteFill style={{ background: "black" }}>
      <Sequence from={s.intro} durationInFrames={s.mamak1 + PUSH}><PushOut at={s.mamak1}><IntroOverBg /></PushOut></Sequence>
      <Sequence from={s.mamak1} durationInFrames={90}><PushIn><Mamak1 /></PushIn></Sequence>
      <Sequence from={s.phone} durationInFrames={165}><PhoneShot /></Sequence>
      {/* mamak.mp4 frame 100 = Blender 2101 (puts the phone down) */}
      <Sequence from={s.mamak2} durationInFrames={130}><Clip src="mamak.mp4" from={100} /><Flash /></Sequence>
      <Sequence from={s.busstop} durationInFrames={110}><Clip src="shot5.mp4" from={17} /><Flash /></Sequence>
      <Sequence from={s.bus} durationInFrames={225}>
        <Clip src="shot67.mp4" />
        <Caption text="No more queuing. Book. Scan. Ride." at={165} />
      </Sequence>
      <Sequence from={s.end} durationInFrames={60}><EndCard /></Sequence>

      {/* sound effects */}
      <Sfx at={s.intro + 45} src="swish.wav" volume={0.7} />
      <Sfx at={s.mamak1} src="whoosh.wav" volume={0.6} />
      <Sfx at={s.phone - 6} src="whoosh.wav" volume={0.5} />
      <Sfx at={s.phone + 85} src="tap.wav" />
      <Sfx at={s.phone + 110} src="chime.wav" volume={0.8} />
      <Sfx at={s.mamak2 + 12} src="clink.wav" volume={0.4} />
      <Sfx at={s.mamak2 + 82} src="clink.wav" volume={0.5} />
      <Sfx at={s.mamak2 + 86} src="ticks.wav" volume={0.8} />
      <Sfx at={s.bus + 70} src="beep.wav" />
      <Sfx at={s.end} src="chime.wav" volume={0.5} />
    </AbsoluteFill>
  );
};
