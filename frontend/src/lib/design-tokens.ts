/**
 * WhizUnik Command — Centralized Design System Tokens
 *
 * Single source of truth for colors, typography, spacing, radius, shadows,
 * and status semantics. Mirrors the CSS custom properties in styles.css so
 * every component can reference tokens programmatically instead of inline
 * hex values.
 *
 * Color semantics (strictly enforced per the Founder Brief):
 *   primary blue   — primary actions, active states, focus
 *   green/success  — completed / healthy states only
 *   amber/attention — attention / pending / warning states only
 *   red/critical   — blocked / overdue-critical / failed states only
 */

// ─── Colors ──────────────────────────────────────────────────────────────
export const colors = {
  // Surfaces
  background: "#ffffff",
  foreground: "#0e1b2c",
  surfaceSubtle: "#f5f8fc",
  surfaceActive: "#e9f2fc",
  card: "#ffffff",
  cardForeground: "#0e1b2c",
  popover: "#ffffff",

  // Primary — deep institutional blue
  primary: "#0067c2",
  primaryHover: "#005bab",
  primaryActive: "#004e94",
  primaryForeground: "#ffffff",
  primarySoft: "#e9f3fe",

  // Semantic data tones
  semSuccess: "#15803d",   // healthy / completed
  semInfo: "#0067c2",      // primary / active / open items
  semAttention: "#b45309", // pending / attention / warning
  semCaution: "#b45309",   // consolidated with amber attention
  semCritical: "#b91c1c",  // blocked / critical overdue / failed
  semNeutral: "#64748b",   // historical / unavailable

  // State colors (status pills)
  destructive: "#b91c1c", // red — blocked / failed
  warning: "#b45309",     // amber — attention / pending
  success: "#15803d",     // green — completed / healthy

  // Borders & inputs
  border: "#dce5ee",
  borderStrong: "#c5d2df",
  input: "#ffffff",
  ring: "#006fcf",

  // Muted text
  muted: "#f1f5f9",
  mutedForeground: "#536273",

  // Sidebar
  sidebar: "#ffffff",
  sidebarForeground: "#111827",
  sidebarPrimary: "#006fcf",
  sidebarPrimaryForeground: "#ffffff",
  sidebarAccent: "#eef7ff",
  sidebarAccentForeground: "#0a4a8a",
  sidebarBorder: "#e5ebf2",

  // Charts (blue family only)
  chart1: "#006fcf",
  chart2: "#3d9be9",
  chart3: "#0a4a8a",
  chart4: "#93c5f4",
  chart5: "#275e9c",

  // Dark mode overrides
  dark: {
    background: "#080d14",
    foreground: "#f4f8fc",
    surfaceSubtle: "#0d141d",
    surfaceActive: "#162638",
    card: "#0d141d",
    cardForeground: "#f4f8fc",
    popover: "#121c27",

    primary: "#3aa8ff",
    primaryForeground: "#06283a",
    primarySoft: "#162638",

    semSuccess: "#4ade80",
    semInfo: "#60a5fa",
    semAttention: "#fbbf24",
    semCaution: "#fb923c",
    semCritical: "#f87171",
    semNeutral: "#94a3b8",

    destructive: "#f87171",
    destructiveForeground: "#450a0a",
    warning: "#7fb5e8",
    warningForeground: "#0a2540",
    success: "#3aa8ff",
    successForeground: "#06283a",

    border: "#223140",
    borderStrong: "#314355",
    input: "#121c27",
    ring: "#3aa8ff",

    muted: "#121c27",
    mutedForeground: "#728293",

    sidebar: "#0d141d",
    sidebarForeground: "#f4f8fc",
    sidebarPrimary: "#3aa8ff",
    sidebarPrimaryForeground: "#06283a",
    sidebarAccent: "#162638",
    sidebarAccentForeground: "#63baff",
    sidebarBorder: "#223140",
  },
} as const;

// ─── Typography scale ────────────────────────────────────────────────────
export const typography = {
  fontDisplay: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  fontSans: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  fontMono: '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace',

  textXs: { fontSize: "0.75rem", lineHeight: "1rem" },
  textSm: { fontSize: "0.875rem", lineHeight: "1.25rem" },
  textBase: { fontSize: "1rem", lineHeight: "1.5rem" },
  textLg: { fontSize: "1.125rem", lineHeight: "1.75rem" },
  textXl: { fontSize: "1.25rem", lineHeight: "1.75rem" },
  text2xl: { fontSize: "1.5rem", lineHeight: "2rem" },
  text3xl: { fontSize: "1.875rem", lineHeight: "2.25rem" },
  fontWeightMedium: 500,
  fontWeightSemibold: 600,
  fontWeightBold: 700,
} as const;

// ─── Spacing & radius ────────────────────────────────────────────────────
export const spacing = {
  xs: "0.25rem",
  sm: "0.5rem",
  md: "1rem",
  lg: "1.5rem",
  xl: "2rem",
  "2xl": "3rem",
} as const;

export const radius = {
  sm: "7px",
  md: "10px",
  lg: "14px",
  xl: "16px",
  "2xl": "20px",
  full: "9999px",
} as const;

export const shadows = {
  xs: "0 1px 2px rgba(14, 27, 44, 0.05)",
  sm: "0 1px 3px rgba(14, 27, 44, 0.06), 0 1px 2px rgba(14, 27, 44, 0.05)",
  md: "0 6px 20px -8px rgba(14, 27, 44, 0.14), 0 2px 8px rgba(14, 27, 44, 0.06)",
  lg: "0 16px 40px -16px rgba(14, 27, 44, 0.22), 0 4px 12px rgba(14, 27, 44, 0.07)",
  brand: "0 8px 22px -8px rgba(0, 103, 194, 0.4), 0 2px 8px rgba(0, 103, 194, 0.14)",
} as const;

// ─── Status semantics — maps every status to a tone ──────────────────────
export type StatusTone = "success" | "attention" | "critical" | "primary" | "neutral";

export const STATUS_TONE_MAP: Record<string, StatusTone> = {
  // Completed / healthy → success (green)
  paid: "success",
  approved: "success",
  completed: "success",
  delivered: "success",
  closed: "success",
  received: "success",

  // Blocked / failed / overdue → critical (red)
  cancelled: "critical",
  rejected: "critical",
  failed: "critical",
  overdue: "critical",
  blocked: "critical",

  // Draft / pending / on hold → attention (amber)
  draft: "attention",
  on_hold: "attention",
  hold: "attention",
  pending: "attention",
  pending_review: "attention",
  pending_approval: "attention",

  // Confirmed / verified / dispatched / picked / packed → primary (blue)
  confirmed: "primary",
  verified: "primary",
  dispatched: "primary",
  picked: "primary",
  packed: "primary",

  // Default
  neutral: "neutral",
};

export function toneForStatus(status: string | null | undefined): StatusTone {
  if (!status) return "neutral";
  const key = String(status).toLowerCase();
  return STATUS_TONE_MAP[key] ?? "neutral";
}

export type DesignTokens = typeof colors;
