/// <reference types="astro/client" />

declare module "*.yaml?raw" {
  const source: string;
  export default source;
}
