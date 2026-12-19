"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
// Server HTML is visible before event handlers are attached on a cold load.
// Don't accept actions that depend on a client handler until it is ready.
export function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
