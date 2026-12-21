/* Geometry stubs for happy-dom, which doesn't lay elements out. */

export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

export function rect({ left, top, width, height }: Box): DOMRect {
    return {
        left, top, width, height,
        x: left, y: top, right: left + width, bottom: top + height,
        toJSON: () => ({}),
    };
}

/** Fixes an element's layout box: client rect and offset size. */
export function setBox(el: HTMLElement, box: Box): void {
    el.getBoundingClientRect = () => rect(box);
    Object.defineProperty(el, "offsetWidth", { configurable: true, get: () => box.width });
    Object.defineProperty(el, "offsetHeight", { configurable: true, get: () => box.height });
}

/** Sets the viewport size seen by window.inner* and documentElement.client*. */
export function setViewport(width: number, height: number): void {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
    Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
    Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: height });
}
