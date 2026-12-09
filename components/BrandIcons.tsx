import React, { useId } from "react";

interface IconProps {
  className?: string;
}

/** Innodata blue neural-microchip logo mark */
export function InnodataLogoIcon({ className = "h-4 w-4" }: IconProps) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="5" x2="12" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0086DF" />
          <stop offset="100%" stopColor="#004B96" />
        </linearGradient>
      </defs>
      {/* Top & bottom chip pins */}
      <path
        d="M9 5.3V2.8M12 5.3V1.8M15 5.3V2.8"
        stroke="#007CD0"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M9 18.7v2.5M12 18.7v3.5M15 18.7v2.5"
        stroke="#004E9A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Left & right chip pins */}
      <path
        d="M5.3 9H2.8M5.3 12H1.8M5.3 15H2.8M18.7 9h2.5M18.7 12h3.5M18.7 15h2.5"
        stroke="#0068B8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Blue silicon die */}
      <rect x="5" y="5" width="14" height="14" rx="2.3" fill={`url(#${gradId})`} />
      {/* Dual-hemisphere neural circuit bars */}
      <g fill="#FFFFFF">
        <rect x="8.6" y="7.2" width="2.8" height="1.25" rx="0.625" />
        <rect x="12.6" y="7.2" width="2.8" height="1.25" rx="0.625" />

        <rect x="7.6" y="9.25" width="3.8" height="1.25" rx="0.625" />
        <rect x="12.6" y="9.25" width="3.8" height="1.25" rx="0.625" />

        <rect x="6.8" y="11.35" width="4.6" height="1.3" rx="0.65" />
        <rect x="12.6" y="11.35" width="4.6" height="1.3" rx="0.65" />

        <rect x="7.6" y="13.45" width="3.8" height="1.25" rx="0.625" />
        <rect x="12.6" y="13.45" width="3.8" height="1.25" rx="0.625" />

        <rect x="8.6" y="15.5" width="2.8" height="1.25" rx="0.625" />
        <rect x="12.6" y="15.5" width="2.8" height="1.25" rx="0.625" />
      </g>
    </svg>
  );
}

/** Official-inspired NVIDIA green emblem silhouette */
export function NvidiaIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="4" width="20" height="16" rx="3.5" fill="#76B900" fillOpacity="0.18" stroke="#76B900" strokeWidth="1.5" />
      <path
        d="M11.2 8.2c-3.1.2-5.4 2-5.8 3.9.9 1.6 3.1 3.3 5.8 3.5v-1.3c-2-.2-3.5-1.3-4.2-2.2.7-.9 2.2-2.1 4.2-2.3v1.2c-1.1.1-2 .7-2.4 1.1.4.4 1.3 1 2.4 1.1V8.2Zm1.3-1.4v2.3c2.4.2 4.3 1.4 5.3 2.9-.7 1.1-2 2.4-4 2.9v1.2c2.8-.5 4.8-2.3 5.7-4.1-.9-1.9-3.4-4.7-7-5.2Zm0 4.9v1.5c1.3.2 2.2.9 2.7 1.5.5-.5.8-1 .9-1.4-.7-.8-1.9-1.4-3.6-1.6Z"
        fill="#8CE000"
      />
    </svg>
  );
}

/** Google 4-color G monogram */
export function GoogleGIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.99 10.99 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.72.13-1.43.34-2.09V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A10.99 10.99 0 0 0 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

/** Google Cloud 4-color cloud mark */
export function GoogleCloudIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#EA4335"
        d="M15.4 10.4 18 7.8a6.8 6.8 0 0 0-11.2 1.7L9.3 12a3.6 3.6 0 0 1 6.1-1.6Z"
      />
      <path
        fill="#4285F4"
        d="M18.6 8.3a5.2 5.2 0 0 1 2.9 7.8l-2.6-2.5a2 2 0 0 0-1.5-3.2h-.9l2.1-2.1Z"
      />
      <path
        fill="#34A853"
        d="M9.6 19.5h7.8a4.8 4.8 0 0 0 4.1-3.4l-2.6-2.5a2 2 0 0 1-1.5 2.7H9.6v3.2Z"
      />
      <path
        fill="#FBBC05"
        d="M6.8 9.5a5 5 0 0 0-4.3 5 5 5 0 0 0 5 5h2.1v-3.2H7.5a1.8 1.8 0 0 1-1.8-1.8c0-.9.6-1.6 1.5-1.8l2.1-.7-2.5-2.5Z"
      />
    </svg>
  );
}

/** Google Cloud Run directional chevrons emblem */
export function CloudRunIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path fill="#AECBFA" d="M4 5.5 9.8 12 4 18.5h4.2L14 12 8.2 5.5H4Z" />
      <path fill="#4285F4" d="m11.2 5.5 5.8 6.5-5.8 6.5h4.4L21.4 12l-5.8-6.5h-4.4Z" />
    </svg>
  );
}

/** Dedicated workstation GPU hardware card emblem */
export function WorkstationGpuIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect
        x="3"
        y="5.5"
        width="18"
        height="11.5"
        rx="2.5"
        fill="#8B5CF6"
        fillOpacity="0.16"
        stroke="#A78BFA"
        strokeWidth="1.5"
      />
      <circle cx="9" cy="11.25" r="2.75" stroke="#C4B5FD" strokeWidth="1.4" />
      <circle cx="9" cy="11.25" r="0.9" fill="#C4B5FD" />
      <path d="M14.5 9.2h4M14.5 11.4h4M14.5 13.6h2.5" stroke="#DDD6FE" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M6.5 17v2.2M10.5 17v2.2M14.5 17v2.2" stroke="#A78BFA" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
