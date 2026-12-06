import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT } from "./theme";

// Shot 1 text. Background is a placeholder until the 3D queue shot from Blender is rendered.
export const Intro: React.FC<{ transparent?: boolean }> = ({ transparent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line1 = spring({ frame, fps, config: { damping: 200 } });
  const strike = interpolate(frame, [45, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const line2 = spring({ frame: frame - 68, fps, config: { damping: 14 } });

  return (
    <AbsoluteFill style={{ background: transparent ? undefined : "linear-gradient(180deg,#2A2350,#151229)", textShadow: "0 4px 24px rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", fontFamily: FONT, color: C.white }}>
      <div style={{ fontSize: 84, fontWeight: 700, opacity: line1, transform: `translateY(${(1 - line1) * 30}px)` }}>
        Tired of{" "}
        <span style={{ position: "relative", display: "inline-block" }}>
          queuing
          <span style={{ position: "absolute", left: -8, right: -8, top: "54%", height: 10, background: C.red, borderRadius: 5, transformOrigin: "left", transform: `scaleX(${strike})` }} />
        </span>{" "}
        for the shuttle?
      </div>
      <div style={{ fontSize: 110, fontWeight: 800, marginTop: 36, opacity: Math.min(1, line2), transform: `scale(${0.8 + 0.2 * line2})` }}>
        Not anymore.
      </div>
    </AbsoluteFill>
  );
};
