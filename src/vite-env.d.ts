/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" builds an offline-only app: no server, accounts live on the device. */
  readonly VITE_LOCAL_ONLY?: string;
}
