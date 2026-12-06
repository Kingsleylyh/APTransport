import React from "react";
import { Composition } from "remotion";
import { Intro } from "./Intro";
import { PhoneShot, PhoneScreen } from "./Phone";
import { Final, FINAL_FRAMES } from "./Final";

// 16:9, 30 fps for the final video; PhoneScreen is portrait so Blender can use it as the phone's screen texture.
export const Root: React.FC = () => (
  <>
    <Composition id="Intro" component={Intro} durationInFrames={120} fps={30} width={1920} height={1080} />
    <Composition id="PhoneShot" component={PhoneShot} durationInFrames={180} fps={30} width={1920} height={1080} />
    <Composition id="PhoneScreen" component={PhoneScreen} durationInFrames={180} fps={30} width={780} height={1688} />
    <Composition id="Final" component={Final} durationInFrames={FINAL_FRAMES} fps={30} width={1920} height={1080} />
  </>
);
