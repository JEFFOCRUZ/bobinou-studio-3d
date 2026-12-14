/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

declare module "replicad-opencascadejs/wasm?url" {
  const src: string;
  export default src;
}

declare module "sculta-3d/sculta.wasm?url" {
  const src: string;
  export default src;
}

declare module "sculta-3d/sculta.wasm" {
  const src: string;
  export default src;
}

declare module "*.ttf?url" {
  const src: string;
  export default src;
}
