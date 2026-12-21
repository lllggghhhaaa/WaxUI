/* DOM helpers shared by the WaxUI browser modules (bundled into each module by esbuild). */

/** The DotNetObjectReference a component passes to its module for callbacks. */
export interface DotNetCallback {
    invokeMethodAsync(methodName: string, ...args: unknown[]): Promise<unknown>;
}

/** Adds a listener and records how to remove it, so state teardown is one loop over removers.
 *  T only narrows the handler's event type for the caller (e.g. on<KeyboardEvent>). */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters
export function on<T extends Event>(
    target: EventTarget,
    type: string,
    handler: (e: T) => void,
    removers: (() => void)[],
    capture = false,
): void {
    const listener: EventListener = (e) => handler(e as T);
    target.addEventListener(type, listener, capture);
    removers.push(() => target.removeEventListener(type, listener, capture));
}

/** Coalesces bursts (scroll, resize, observers) into at most one call per animation frame. */
export function perFrame(work: () => void, removers: (() => void)[]): () => void {
    let frame = 0;
    removers.push(() => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
    });

    return () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            work();
        });
    };
}
