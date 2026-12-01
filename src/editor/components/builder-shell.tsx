"use client";

import * as React from "react";
import { IframeCanvas } from "../canvas/iframe-canvas";
import { LeftPanel } from "../panels/left-panel";
import { PropertyPanel } from "../panels/property-panel";
import { TopBar } from "./top-bar";

export function BuilderShell({
  onSave,
  showLeftPanel = true,
  showTopBar = true,
  showPropertyPanel = true,
}: {
  onSave?: () => void;
  showLeftPanel?: boolean;
  showTopBar?: boolean;
  showPropertyPanel?: boolean;
}) {
  return (
    <div className="flex h-full min-h-[680px] w-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {showTopBar ? <TopBar onSave={onSave} /> : null}
      <div className="flex min-h-0 flex-1">
        {showLeftPanel ? <LeftPanel /> : null}
        <IframeCanvas />
        {showPropertyPanel ? <PropertyPanel /> : null}
      </div>
    </div>
  );
}
