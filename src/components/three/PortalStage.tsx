"use client";
import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import type { DayBar } from "./Portal";

const Portal = dynamic(() => import("./Portal"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-mute">Opening portal…</div> });
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="grid h-full place-items-center p-6 text-center text-sm text-mute">3D view needs WebGL, which this browser does not provide. Everything else works; use the menu to navigate.</div> : this.props.children; }
}
export const PortalStage = ({ bars }: { bars: DayBar[] }) => <div className="glass h-[300px] overflow-hidden sm:h-[400px]"><Guard><Portal bars={bars} /></Guard></div>;
