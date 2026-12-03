// Set per `npm run build` (vite `define`), the same value in every bundle of one
// build. The side panel compares it with the content script's to spot a stale tab.
declare const __BUILD_ID__: string;
export const BUILD_ID: string = __BUILD_ID__;

// "v0.2.0 · 3 Dec 16:42": version and build time (buildInfo.ts), named in the stale-tab warning.
declare const __BUILD_LABEL__: string;
export const BUILD_LABEL: string = __BUILD_LABEL__;
