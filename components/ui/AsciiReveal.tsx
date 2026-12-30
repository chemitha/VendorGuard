"use client";

import React, { type ReactNode } from "react";
import { AsciiSkeleton as BaseAsciiSkeleton, type AsciiSkeletonProps } from "ascii-reveal";

/**
 * AsciiSkeleton
 * Renders instant fine-dot Braille skeleton glyphs (⠢⠔⠑⠊⠡⠌⠒⠤⠕⠪) with animated shimmer sweep.
 */
export function AsciiSkeleton({
  variant = "braille",
  ...props
}: AsciiSkeletonProps) {
  return <BaseAsciiSkeleton variant={variant} {...props} />;
}

export type { AsciiSkeletonProps, SkeletonVariant } from "ascii-reveal";

/**
 * SoftCrossfade / AsciiReveal
 * Replaces character-grid scrambling with clean, soft 200-300ms opacity crossfade transitions.
 */
export interface AsciiRevealProps {
  children?: ReactNode;
  loading?: boolean;
  className?: string;
  duration?: "fast" | "cinematic";
  as?: React.ElementType;
}

export function AsciiReveal({
  children,
  loading = false,
  className = "",
  as: Tag = "div",
}: AsciiRevealProps) {
  return (
    <Tag
      className={`transition-opacity duration-300 ${
        loading ? "opacity-0" : "opacity-100"
      } ${className}`}
    >
      {children}
    </Tag>
  );
}
