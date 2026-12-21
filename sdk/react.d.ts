import type { ForwardRefExoticComponent, HTMLAttributes, RefAttributes } from 'react';
import type { InlayController, InlayOptions, SVGSource } from './index.js';

export type InlayProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  keyof InlayOptions | 'children' | 'dangerouslySetInnerHTML' | 'onError'
> & Omit<InlayOptions, 'from' | 'to'> & {
  from: SVGSource;
  to: SVGSource;
  onReady?: (controller: InlayController) => void;
  onError?: (error: Error) => void;
};

export declare const Inlay: ForwardRefExoticComponent<InlayProps & RefAttributes<InlayController>>;
export default Inlay;
