/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CAST_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css' {
  const css: string;
  export default css;
}
