"use client";

import React from "react";
import { OverflowScrollable, OverflowScrollableProps } from "./OverflowScrollable";

export type ScrollableTabContainerProps = OverflowScrollableProps;

export function ScrollableTabContainer(props: ScrollableTabContainerProps) {
  return <OverflowScrollable {...props} />;
}
