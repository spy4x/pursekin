/**
 * What a virtual list reads from the browser and happy-dom lacks: observers that never report, so
 * the list keeps its estimated heights, and a window height for its first viewport.
 */
class Observer {
  observe() {}
  disconnect() {}
}

export function stubVirtualListGlobals(): void {
  Object.assign(globalThis, {
    ResizeObserver: Observer,
    IntersectionObserver: Observer,
    innerHeight: 800,
  })
}
