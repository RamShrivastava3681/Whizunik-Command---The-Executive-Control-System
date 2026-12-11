/**
 * Feature flags for the WhizUnik Hub simplification overhaul.
 *
 * `HUB_V2_ENABLED` controls the 5-area navigation shell and redesigned
 * Command Centre. Enabled by default in development; in production, opt in via
 * `VITE_HUB_SIMPLIFICATION_V2=true` (or `VITE_COMMAND_CENTRE_ENABLED=true`).
 * Setting either flag to `"false"` immediately restores the legacy UI.
 */
export const HUB_V2_ENABLED: boolean = import.meta.env.VITE_HUB_SIMPLIFICATION_V2
  ? import.meta.env.VITE_HUB_SIMPLIFICATION_V2 === "true"
  : import.meta.env.VITE_COMMAND_CENTRE_ENABLED
    ? import.meta.env.VITE_COMMAND_CENTRE_ENABLED === "true"
    : import.meta.env.DEV;
