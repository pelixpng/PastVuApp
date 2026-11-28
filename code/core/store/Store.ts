import { useSyncExternalStore } from 'react'

/**
 * The app's state layer: a plain class whose fields are the state. A method that
 * changes what the interface reads calls `emit()` once it is done; components read the store
 * through `useStore`, which re-renders them on the next emit. Stores live at module level, are
 * owned by a screen as its model, or by another store (PostColorize, PlaceSearch); plain classes,
 * they work the same from screens, services and other stores.
 *
 * Nothing tracks reads: a component that reads a store must subscribe to it with `useStore`. A
 * change made without `emit()` reaches the screen only with the next unrelated render.
 */
export class Store {
  private listeners = new Set<() => void>()
  /** Named apart from the subclasses' own fields: a store may well keep a `version` of its own. */
  private storeVersion = 0
  /** Stores whose changes this one's subscribers hear too; see `follow`. */
  private followed: Store[] = []

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    const unfollow = this.followed.map(store => store.subscribe(listener))
    return () => {
      this.listeners.delete(listener)
      for (const stop of unfollow) stop()
    }
  }

  /** Changes whenever this store or one it follows emits. */
  getVersion = (): number =>
    this.followed.reduce((sum, store) => sum + store.getVersion(), this.storeVersion)

  /** Call after changing anything the interface reads. */
  protected emit() {
    this.storeVersion++
    for (const listener of [...this.listeners]) listener()
  }

  /**
   * For a store whose getters read other stores (a view over a shared store, a link that takes a
   * setting): whoever subscribes to it is subscribed to those as well, and re-renders on their
   * changes too. Only while subscribed, so a store dropped with its screen leaves nothing behind in
   * the shared ones. Call it from the constructor, before anything subscribes; no cycles.
   */
  protected follow(...stores: Store[]) {
    this.followed.push(...stores)
  }
}

/** Re-renders on every change of the store; read its fields directly from the returned store. */
export function useStore<S extends Store>(store: S): S
/**
 * Re-renders only when the selected value changes (compared with `Object.is`), so select a
 * primitive or a reference the store keeps stable between changes.
 */
export function useStore<S extends Store, T>(store: S, selector: (store: S) => T): T
export function useStore<S extends Store, T>(store: S, selector?: (store: S) => T) {
  const selected = useSyncExternalStore<T | number>(
    store.subscribe,
    selector ? () => selector(store) : store.getVersion,
  )
  return selector ? selected : store
}
