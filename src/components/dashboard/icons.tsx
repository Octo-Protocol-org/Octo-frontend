/** Line-style nav icons, matching the sidebar's minimal glyph aesthetic — used where a plain
 * unicode character doesn't read clearly enough (e.g. the gas-pump emoji it replaces). */

export function GasPumpIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 21V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v16" />
      <path d="M3 21h10" />
      <path d="M6 9h4" />
      <path d="M12 8h2.5L18 11.5V18a1.5 1.5 0 0 0 3 0v-6.7a1 1 0 0 0-.3-.7L17 7" />
    </svg>
  );
}

function NavIcon({ className = "h-4 w-4", children }: { className?: string; children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

type IconProps = { className?: string };

export const HomeIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></NavIcon>
);
export const RecoveryIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></NavIcon>
);
export const TerminalIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M4 6l6 6-6 6" /><path d="M13 19h7" /></NavIcon>
);
export const AuditIcon = (p: IconProps) => (
  <NavIcon {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></NavIcon>
);
export const SettingsIcon = (p: IconProps) => (
  <NavIcon {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></NavIcon>
);
export const OverviewIcon = (p: IconProps) => (
  <NavIcon {...p}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></NavIcon>
);
export const DollarIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M12 3v18" /><path d="M16 7.5C15 6.5 13.7 6 12 6c-2.2 0-4 1-4 3s1.8 2.5 4 3 4 1 4 3-1.8 3-4 3c-1.7 0-3-.5-4-1.5" /></NavIcon>
);
export const ClockIcon = (p: IconProps) => (
  <NavIcon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></NavIcon>
);
export const AddressIcon = (p: IconProps) => (
  <NavIcon {...p}><rect x="4" y="4" width="16" height="16" rx="2" /></NavIcon>
);
export const LinkIcon = (p: IconProps) => (
  <NavIcon {...p}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></NavIcon>
);
export const WebhookIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M4 8h14l-3-3" /><path d="M20 16H6l3 3" /></NavIcon>
);
export const ShieldIcon = (p: IconProps) => (
  <NavIcon {...p}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></NavIcon>
);
