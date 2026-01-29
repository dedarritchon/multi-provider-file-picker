/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GURU_CLIENT_ID: string
  readonly VITE_GURU_CLIENT_SECRET: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
