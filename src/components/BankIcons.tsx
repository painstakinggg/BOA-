import React from 'react';

interface IconProps {
  className?: string;
}

/** Dollar symbol inside circular outline (Bottom Nav Item 1: Accounts) */
export const NavAccountsIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeWidth="1.65" />
    <path
      d="M14 8.2v11.6M16.7 11.1c0-1.15-1.15-1.9-2.7-1.9s-2.65.75-2.65 1.9c0 2.15 5.35 1.45 5.35 3.75 0 1.2-1.15 2-2.7 2s-2.75-.75-2.75-1.95"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Money transfer symbol with directional arrows (Bottom Nav Item 2: Transfer | Zelle®) */
export const NavTransferIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 32 28" fill="none" className={className} aria-hidden="true">
    <circle cx="16" cy="14" r="8.2" stroke="currentColor" strokeWidth="1.55" />
    <path
      d="M16 9.5v9M18.1 11.7c0-.85-.9-1.45-2.1-1.45s-2.05.6-2.05 1.45c0 1.65 4.15 1.1 4.15 2.9 0 .9-.9 1.5-2.1 1.5s-2.15-.55-2.15-1.5"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
    />
    <path d="M5.5 14H2.5m0 0l2.2-2.2M2.5 14l2.2 2.2" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M26.5 14h3m0 0l-2.2-2.2m2.2 2.2l-2.2 2.2" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Dollar inside circle with outgoing right arrow (Bottom Nav Item 3: Bill Pay) */
export const NavBillPayIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 30 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M21.2 8.2A9.2 9.2 0 1 0 21.2 19.8"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M14.2 9.3v9.4M16.4 11.7c0-.9-.95-1.55-2.2-1.55s-2.15.65-2.15 1.55c0 1.75 4.35 1.2 4.35 3.05 0 .95-.95 1.6-2.2 1.6s-2.25-.6-2.25-1.6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path d="M19 14h8m0 0l-2.7-2.7M27 14l-2.7 2.7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Check outline with downward deposit arrow (Bottom Nav Item 4: Deposit Checks) */
export const NavDepositIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 30 28" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="5.5" width="22" height="14" rx="1.8" stroke="currentColor" strokeWidth="1.55" />
    <path d="M7.5 10h6M7.5 13.5h4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
    <circle cx="15" cy="19.5" r="4.8" fill="white" />
    <path d="M15 13.5v9m0 0l-3-3m3 3l3-3" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Three horizontal lines (Bottom Nav Item 5: Menu) */
export const NavMenuIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 8.5h19M4.5 14h19M4.5 19.5h19" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);
