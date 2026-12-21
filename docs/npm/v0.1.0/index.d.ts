/** A relative or absolute URL, SVG markup, an SVG element, or an SVG file. */
export type SVGSource = string | URL | SVGSVGElement | Blob;

export interface InlayOptions {
  from: SVGSource;
  to: SVGSource;
  /** Milliseconds per transition. Default 1150. */
  duration?: number;
  /** Milliseconds to hold a shape between transitions. Default 1800. */
  hold?: number;
  /** Start after loading unless the user prefers reduced motion. Default true. */
  autoplay?: boolean;
  /** Alternate between both shapes. Default true. */
  loop?: boolean;
  /** 'auto', 'transparent', or a CSS color. Default 'auto'. */
  background?: string;
  /** Preserve original textures or interpolate per-piece colors. Default 'source'. */
  color?: 'source' | 'scene';
  /** A fixed budget of 6 to 48 can reduce fit. Default 'auto'. */
  pieces?: 'auto' | number;
  /** Remove contiguous solid margins on both inputs. Default false. */
  stripBackground?: boolean;
  /** Honor prefers-reduced-motion. Default true. */
  respectReducedMotion?: boolean;
  /** Accessible name for the canvas. Omit for decorative animation. */
  label?: string;
}

export interface InlayController {
  readonly ready: Promise<InlayController>;
  readonly canvas: HTMLCanvasElement;
  /** Zero before the first frame is ready. */
  readonly pieceCount: number;
  /** 0 is the source and 1 is the destination. */
  readonly progress: number;
  readonly playing: boolean;
  /** Intersection over union in percent for the extracted source and target. */
  readonly fit: readonly [number, number] | null;
  play(): void;
  pause(): void;
  /** Move once to the opposite shape. Reverses an in-flight transition. */
  toggle(): void;
  /** Pause and render an absolute position between 0 and 1. */
  seek(progress: number): void;
  /** Stop work, release resources and remove only this instance's canvas. */
  destroy(): void;
}

export declare function createInlay(
  container: string | HTMLElement,
  options: InlayOptions
): InlayController;
