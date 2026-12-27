import { StrictMode } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { App } from "./App";

export function SiteRoot({ path }: { path: string }) {
  return <StrictMode><LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user"><App initialPath={path} /></MotionConfig></LazyMotion></StrictMode>;
}
