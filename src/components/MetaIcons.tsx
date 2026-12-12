import React from 'react';
import { MetadataCategoryKey } from '../types';

const PuzzleOverlay: React.FC = () => (
  <g transform="translate(0, 8)">
    <path
      d="M1,2 H3.2 C3.2,1 4.8,1 4.8,2 H7 V4.2 C8,4.2 8,5.8 7,5.8 V8 H1 Z"
      fill="#fbbf24"
      stroke="#78350f"
      strokeWidth="0.7"
    />
  </g>
);

export const IconConfigRoot: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <defs>
      <radialGradient id="cfgBall" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="65%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#a16207" />
      </radialGradient>
    </defs>
    <circle cx="8.5" cy="7.5" r="5.5" fill="url(#cfgBall)" stroke="#854d0e" strokeWidth="0.8" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconCommonFolder: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <circle cx="8" cy="4.8" r="2.7" fill="#60a5fa" stroke="#1d4ed8" strokeWidth="0.8" />
    <circle cx="5.2" cy="10.4" r="2.7" fill="#4ade80" stroke="#15803d" strokeWidth="0.8" />
    <circle cx="10.8" cy="10.4" r="2.7" fill="#fb923c" stroke="#c2410c" strokeWidth="0.8" />
  </svg>
);

export const IconAttributePill: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="6" width="12" height="4" rx="2" fill="#93c5fd" stroke="#3b5998" strokeWidth="0.9" />
    <line x1="4" y1="7.2" x2="12" y2="7.2" stroke="#e0f2fe" strokeWidth="0.8" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconTabularSection: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <rect x="2" y="2.5" width="12" height="3" fill="#6488b4" stroke="#475569" strokeWidth="0.8" />
    <line x1="6" y1="5.5" x2="6" y2="13.5" stroke="#94a3b8" strokeWidth="0.8" />
    <line x1="10" y1="5.5" x2="10" y2="13.5" stroke="#94a3b8" strokeWidth="0.8" />
    <line x1="2" y1="8.2" x2="14" y2="8.2" stroke="#cbd5e1" strokeWidth="0.8" />
    <line x1="2" y1="10.8" x2="14" y2="10.8" stroke="#cbd5e1" strokeWidth="0.8" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconDimension: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <path d="M5,2 V11 H14" fill="none" stroke="#475569" strokeWidth="1.2" />
    <path d="M5,2 L3.5,4.2 M5,2 L6.5,4.2" fill="none" stroke="#475569" strokeWidth="1" />
    <path d="M14,11 L11.8,9.5 M14,11 L11.8,12.5" fill="none" stroke="#475569" strokeWidth="1" />
    <circle cx="5" cy="11" r="1.8" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.6" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconResource: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <polygon
      points="5,3 11,3 12.5,5.5 12.5,12.5 5,12.5 3.5,10 3.5,5"
      fill="#4ade80"
      stroke="#15803d"
      strokeWidth="0.9"
    />
    <polyline points="4,5.5 10.5,5.5 12.5,3.5" fill="none" stroke="#bbf7d0" strokeWidth="0.8" />
    <line x1="10.5" y1="5.5" x2="10.5" y2="12.5" stroke="#16a34a" strokeWidth="0.8" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconFormNode: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="2.5" width="12" height="11" rx="0.8" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <rect x="2" y="2.5" width="12" height="2.6" fill="#4b7bb8" />
    <line x1="4" y1="7" x2="8" y2="7" stroke="#64748b" strokeWidth="1" />
    <rect x="9" y="6.2" width="3.5" height="1.6" fill="#cbd5e1" />
    <line x1="4" y1="9.8" x2="7.5" y2="9.8" stroke="#64748b" strokeWidth="1" />
    <rect x="9" y="9" width="3.5" height="1.6" fill="#cbd5e1" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconCommandNode: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <circle cx="8" cy="8" r="5.8" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.9" />
    <circle cx="8" cy="8" r="4.3" fill="#ffffff" stroke="#eab308" strokeWidth="0.6" />
    <polygon points="6.8,5.4 11,8 6.8,10.6" fill="#ca8a04" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconTemplateNode: React.FC<{ isExtension?: boolean }> = ({ isExtension }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <rect x="4.5" y="5" width="7" height="6" fill="none" stroke="#dc2626" strokeWidth="0.9" strokeDasharray="1.5,1" />
    <line x1="6" y1="7.2" x2="10" y2="7.2" stroke="#64748b" strokeWidth="0.9" />
    <line x1="6" y1="9.2" x2="10" y2="9.2" stroke="#64748b" strokeWidth="0.9" />
    {isExtension && <PuzzleOverlay />}
  </svg>
);

export const IconModuleNode: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <path d="M3,2 H10.5 L13,4.5 V14 H3 Z" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <path d="M10.5,2 V4.5 H13" fill="#e2e8f0" stroke="#475569" strokeWidth="0.7" />
    <line x1="5" y1="7" x2="11" y2="7" stroke="#2563eb" strokeWidth="1" />
    <line x1="5" y1="9.2" x2="10" y2="9.2" stroke="#dc2626" strokeWidth="1" />
    <line x1="5" y1="11.4" x2="11" y2="11.4" stroke="#16a34a" strokeWidth="1" />
  </svg>
);

export const IconCategory: React.FC<{
  category: MetadataCategoryKey;
  isExtension?: boolean;
}> = ({ category, isExtension }) => {
  const renderShape = () => {
    switch (category) {
      case 'Constants':
        return (
          <>
            <rect x="2.5" y="2.5" width="4.5" height="4.5" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="0.8" />
            <rect x="8.5" y="2.5" width="4.5" height="4.5" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="0.8" />
            <rect x="2.5" y="8.5" width="4.5" height="4.5" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="0.8" />
            <rect x="8.5" y="8.5" width="4.5" height="4.5" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="0.8" />
          </>
        );
      case 'Catalogs':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="2" y="2.5" width="12" height="3" fill="#facc15" stroke="#a16207" strokeWidth="0.8" />
            <line x1="6" y1="2.5" x2="6" y2="13.5" stroke="#64748b" strokeWidth="0.8" />
            <line x1="10" y1="2.5" x2="10" y2="13.5" stroke="#64748b" strokeWidth="0.8" />
          </>
        );
      case 'Documents':
        return (
          <>
            <path d="M3,2 H10.5 L13,4.5 V14 H3 Z" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <path d="M10.5,2 V4.5 H13" fill="#e2e8f0" stroke="#475569" strokeWidth="0.7" />
            <line x1="5" y1="6.5" x2="11" y2="6.5" stroke="#64748b" strokeWidth="1" />
            <line x1="5" y1="9" x2="11" y2="9" stroke="#64748b" strokeWidth="1" />
            <line x1="5" y1="11.5" x2="9.5" y2="11.5" stroke="#64748b" strokeWidth="1" />
          </>
        );
      case 'DocumentJournals':
        return (
          <>
            <rect x="3" y="2" width="10" height="12" rx="1" fill="#4ade80" stroke="#166534" strokeWidth="0.9" />
            <line x1="5" y1="2" x2="5" y2="14" stroke="#15803d" strokeWidth="1" />
            <line x1="7" y1="5.5" x2="11" y2="5.5" stroke="#ffffff" strokeWidth="1" />
            <line x1="7" y1="8.5" x2="11" y2="8.5" stroke="#ffffff" strokeWidth="1" />
          </>
        );
      case 'Enums':
        return (
          <>
            <text x="1.5" y="11.5" fontSize="11" fontWeight="700" fill="#334155" fontFamily="Consolas, monospace">
              {'{'}
            </text>
            <circle cx="6.5" cy="9.5" r="1" fill="#2563eb" />
            <circle cx="8.8" cy="9.5" r="1" fill="#2563eb" />
            <text x="10.2" y="11.5" fontSize="11" fontWeight="700" fill="#334155" fontFamily="Consolas, monospace">
              {'}'}
            </text>
          </>
        );
      case 'Reports':
        return (
          <>
            <path d="M2.5,2 H10.5 L13,4.5 V14 H2.5 Z" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="4.5" y="7.5" width="2" height="4.5" fill="#dc2626" />
            <rect x="7" y="5.5" width="2" height="6.5" fill="#16a34a" />
            <rect x="9.5" y="8.5" width="2" height="3.5" fill="#2563eb" />
          </>
        );
      case 'DataProcessors':
        return (
          <>
            <rect x="2.5" y="9" width="9" height="4.5" rx="0.8" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.9" />
            <polygon points="10.5,2 14,5.5 10.5,9 7,5.5" fill="#facc15" stroke="#a16207" strokeWidth="0.8" />
            <path d="M6.5,5 H4.5 V10.5" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="1.5,1" />
          </>
        );
      case 'ChartsOfCharacteristicTypes':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <line x1="2" y1="6" x2="14" y2="6" stroke="#64748b" strokeWidth="0.8" />
            <circle cx="4.5" cy="4.2" r="0.9" fill="#2563eb" />
            <circle cx="7.5" cy="4.2" r="0.9" fill="#16a34a" />
            <circle cx="10.5" cy="4.2" r="0.9" fill="#dc2626" />
            <line x1="6" y1="6" x2="6" y2="13.5" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1="10" y1="6" x2="10" y2="13.5" stroke="#cbd5e1" strokeWidth="0.8" />
          </>
        );
      case 'ChartsOfAccounts':
        return (
          <text x="1.5" y="12" fontSize="10.5" fontWeight="700" fill="#2563eb" fontFamily="serif">
            Тт
          </text>
        );
      case 'ChartsOfCalculationTypes':
        return (
          <>
            <polygon points="8,2 13.5,5 8,8 2.5,5" fill="#4ade80" stroke="#166534" strokeWidth="0.7" />
            <polygon points="8,5.5 13.5,8.5 8,11.5 2.5,8.5" fill="#22c55e" stroke="#166534" strokeWidth="0.7" />
            <polygon points="8,9 13.5,12 8,15 2.5,12" fill="#16a34a" stroke="#14532d" strokeWidth="0.7" />
          </>
        );
      case 'InformationRegisters':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="2.5" y="3" width="3.5" height="3" fill="#4ade80" />
            <rect x="6.5" y="6.5" width="3.5" height="3" fill="#22c55e" />
            <rect x="10" y="3" width="3.5" height="3" fill="#86efac" />
            <line x1="6" y1="2.5" x2="6" y2="13.5" stroke="#64748b" strokeWidth="0.8" />
            <line x1="10" y1="2.5" x2="10" y2="13.5" stroke="#64748b" strokeWidth="0.8" />
            <line x1="2" y1="6" x2="14" y2="6" stroke="#64748b" strokeWidth="0.8" />
            <line x1="2" y1="9.8" x2="14" y2="9.8" stroke="#64748b" strokeWidth="0.8" />
          </>
        );
      case 'AccumulationRegisters':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <ellipse cx="8" cy="10.5" rx="4" ry="1.8" fill="#facc15" stroke="#a16207" strokeWidth="0.7" />
            <ellipse cx="8" cy="8" rx="4" ry="1.8" fill="#fde047" stroke="#a16207" strokeWidth="0.7" />
            <ellipse cx="8" cy="5.5" rx="4" ry="1.8" fill="#fef08a" stroke="#a16207" strokeWidth="0.7" />
          </>
        );
      case 'AccountingRegisters':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <text x="3.5" y="11" fontSize="8.5" fontWeight="700" fill="#2563eb" fontFamily="serif">
              Тт
            </text>
          </>
        );
      case 'CalculationRegisters':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <polygon points="8,4.2 12.2,8 8,11.8 3.8,8" fill="#22c55e" stroke="#166534" strokeWidth="0.7" />
          </>
        );
      case 'BusinessProcesses':
        return (
          <>
            <rect x="5.5" y="2" width="5" height="3.2" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="0.7" />
            <path d="M8,5.2 V7.5 H4.5 V9.5 M8,7.5 H11.5 V9.5" fill="none" stroke="#475569" strokeWidth="0.8" />
            <circle cx="4.5" cy="11.2" r="2" fill="#facc15" stroke="#a16207" strokeWidth="0.7" />
            <polygon points="11.5,9.2 13.8,11.5 11.5,13.8 9.2,11.5" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.7" />
          </>
        );
      case 'Tasks':
        return (
          <>
            <rect x="3" y="2.5" width="10" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="3" y="2.5" width="10" height="2.4" fill="#3b82f6" />
            <circle cx="5.2" cy="7.2" r="0.9" fill="#dc2626" />
            <line x1="7.2" y1="7.2" x2="11.2" y2="7.2" stroke="#475569" strokeWidth="1" />
            <circle cx="5.2" cy="10.2" r="0.9" fill="#2563eb" />
            <line x1="7.2" y1="10.2" x2="11.2" y2="10.2" stroke="#475569" strokeWidth="1" />
          </>
        );
      case 'CommonForms':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="2" y="2.5" width="12" height="2.6" fill="#4b7bb8" />
            <line x1="4" y1="7.5" x2="11" y2="7.5" stroke="#64748b" strokeWidth="1" />
            <line x1="4" y1="10" x2="10" y2="10" stroke="#64748b" strokeWidth="1" />
          </>
        );
      case 'CommonCommands':
        return (
          <>
            <circle cx="8" cy="8" r="5.5" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.9" />
            <polygon points="6.6,5.2 11,8 6.6,10.8" fill="#ca8a04" />
          </>
        );
      case 'CommonModules':
        return (
          <>
            <path d="M3,2 H10.5 L13,4.5 V14 H3 Z" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <text x="4.5" y="11.5" fontSize="7" fontWeight="700" fill="#2563eb" fontFamily="sans-serif">
              M
            </text>
          </>
        );
      case 'Roles':
        return (
          <>
            <circle cx="8" cy="4.8" r="2.6" fill="#fde047" stroke="#a16207" strokeWidth="0.9" />
            <circle cx="8" cy="4.8" r="0.9" fill="#ffffff" />
            <path d="M8,7.4 V13.8 M8,10.5 H10.5 M8,12.6 H10.2" stroke="#a16207" strokeWidth="1.3" strokeLinecap="round" />
          </>
        );
      case 'Subsystems':
        return (
          <>
            <path d="M8,5.5 V8 H4.2 V10 M8,8 H11.8 V10" fill="none" stroke="#64748b" strokeWidth="1" />
            <rect x="6" y="2" width="4" height="3.5" rx="0.6" fill="#fb923c" stroke="#9a3412" strokeWidth="0.8" />
            <rect x="2.2" y="10" width="4" height="3.5" rx="0.6" fill="#fdba74" stroke="#9a3412" strokeWidth="0.8" />
            <rect x="9.8" y="10" width="4" height="3.5" rx="0.6" fill="#fdba74" stroke="#9a3412" strokeWidth="0.8" />
          </>
        );
      case 'SessionParameters':
        return (
          <>
            <polygon points="8,2 14,8 8,14 2,8" fill="#60a5fa" stroke="#1e40af" strokeWidth="0.9" />
            <polygon points="8,4.6 11.4,8 8,11.4 4.6,8" fill="#dbeafe" />
          </>
        );
      case 'CommonAttributes':
        return (
          <>
            <rect x="2" y="5.8" width="12" height="4.4" rx="2.2" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.9" />
            <line x1="4.2" y1="7.2" x2="11.8" y2="7.2" stroke="#eff6ff" strokeWidth="0.9" />
          </>
        );
      case 'ExchangePlans':
        return (
          <>
            <rect x="2" y="2.5" width="5.2" height="4.2" rx="0.6" fill="#4ade80" stroke="#166534" strokeWidth="0.8" />
            <rect x="8.8" y="9.3" width="5.2" height="4.2" rx="0.6" fill="#60a5fa" stroke="#1e40af" strokeWidth="0.8" />
            <path d="M8.5,4.2 H12 V7.5 M7.5,11.8 H4 V8.5" fill="none" stroke="#334155" strokeWidth="1" />
            <polygon points="12,8 10.6,6.4 13.4,6.4" fill="#334155" />
            <polygon points="4,8 2.6,9.6 5.4,9.6" fill="#334155" />
          </>
        );
      case 'FilterCriteria':
        return (
          <>
            <rect x="2.5" y="2" width="11" height="12" rx="0.8" fill="#ffffff" stroke="#64748b" strokeWidth="0.8" />
            <polygon points="4,4 12,4 9,8 9,12 7,11 7,8" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.8" />
          </>
        );
      case 'EventSubscriptions':
        return (
          <>
            <path d="M3,2 H11 L13,4 V14 H3 Z" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <polygon points="8.8,3.8 5.5,8.6 8,8.6 6.8,12.5 10.8,7.4 8.2,7.4" fill="#facc15" stroke="#a16207" strokeWidth="0.7" />
          </>
        );
      case 'ScheduledJobs':
        return (
          <>
            <circle cx="8" cy="8" r="5.6" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1" />
            <path d="M8,4.6 V8 L10.5,9.6" fill="none" stroke="#1e3a8a" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="8" cy="3.3" r="0.8" fill="#dc2626" />
          </>
        );
      case 'Bots':
        return (
          <>
            <line x1="8" y1="2" x2="8" y2="4.2" stroke="#475569" strokeWidth="1" />
            <circle cx="8" cy="2" r="0.9" fill="#3b82f6" />
            <rect x="3" y="4.2" width="10" height="8.6" rx="2.4" fill="#e2e8f0" stroke="#475569" strokeWidth="0.9" />
            <rect x="4.5" y="6.2" width="7" height="3.2" rx="1" fill="#1e293b" />
            <circle cx="6.4" cy="7.8" r="0.9" fill="#38bdf8" />
            <circle cx="9.6" cy="7.8" r="0.9" fill="#38bdf8" />
            <line x1="6" y1="11" x2="10" y2="11" stroke="#64748b" strokeWidth="0.9" />
          </>
        );
      case 'FunctionalOptions':
        return (
          <>
            <rect x="2" y="4" width="12" height="3.2" rx="1.6" fill="#fed7aa" stroke="#c2410c" strokeWidth="0.8" />
            <circle cx="11.2" cy="5.6" r="1.2" fill="#ea580c" />
            <rect x="2" y="9" width="12" height="3.2" rx="1.6" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.8" />
            <circle cx="4.8" cy="10.6" r="1.2" fill="#64748b" />
          </>
        );
      case 'FunctionalOptionsParameters':
        return (
          <>
            <text x="2.2" y="8.2" fontSize="6.8" fontWeight="700" fill="#334155" fontFamily="Consolas, monospace">
              (...)
            </text>
            <rect x="2.2" y="10" width="11.6" height="3" rx="1.4" fill="#fed7aa" stroke="#c2410c" strokeWidth="0.8" />
          </>
        );
      case 'DefinedTypes':
        return (
          <>
            <rect x="2" y="5.5" width="3.5" height="5" rx="0.5" fill="#93c5fd" stroke="#1d4ed8" strokeWidth="0.8" />
            <rect x="6.25" y="5.5" width="3.5" height="5" rx="0.5" fill="#60a5fa" stroke="#1d4ed8" strokeWidth="0.8" />
            <rect x="10.5" y="5.5" width="3.5" height="5" rx="0.5" fill="#3b82f6" stroke="#1d4ed8" strokeWidth="0.8" />
          </>
        );
      case 'SettingsStorages':
        return (
          <>
            <ellipse cx="9.2" cy="5" rx="4.2" ry="1.8" fill="#cbd5e1" stroke="#475569" strokeWidth="0.8" />
            <path d="M5,5 V11.5 C5,12.5 13.4,12.5 13.4,11.5 V5" fill="#e2e8f0" stroke="#475569" strokeWidth="0.8" />
            <circle cx="5.2" cy="10.5" r="2.6" fill="#94a3b8" stroke="#334155" strokeWidth="0.8" />
            <circle cx="5.2" cy="10.5" r="0.9" fill="#ffffff" />
          </>
        );
      case 'CommandGroups':
        return (
          <>
            <path d="M2,4.2 H6.2 L7.5,5.6 H14 V13 H2 Z" fill="#fde047" stroke="#a16207" strokeWidth="0.9" />
            <polygon points="7.5,7.2 11.2,9.4 7.5,11.6" fill="#16a34a" />
          </>
        );
      case 'CommonTemplates':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <rect x="4.2" y="4.8" width="7.6" height="6.4" fill="none" stroke="#dc2626" strokeWidth="0.9" strokeDasharray="1.5,1" />
            <line x1="5.8" y1="7" x2="10.2" y2="7" stroke="#64748b" strokeWidth="0.9" />
            <line x1="5.8" y1="9.2" x2="10.2" y2="9.2" stroke="#64748b" strokeWidth="0.9" />
          </>
        );
      case 'CommonPictures':
        return (
          <>
            <rect x="2" y="2.5" width="12" height="11" fill="#e0f2fe" stroke="#475569" strokeWidth="0.9" />
            <circle cx="5.2" cy="5.8" r="1.4" fill="#facc15" />
            <polygon points="2.5,13 7,8 10.5,11 12,9.5 13.5,13" fill="#22c55e" />
          </>
        );
      case 'XDTOPackages':
        return (
          <>
            <polygon points="8,2 13.8,4.8 13.8,11.2 8,14 2.2,11.2 2.2,4.8" fill="#fdba74" stroke="#9a3412" strokeWidth="0.9" />
            <polyline points="2.2,4.8 8,7.6 13.8,4.8" fill="none" stroke="#9a3412" strokeWidth="0.8" />
            <line x1="8" y1="7.6" x2="8" y2="14" stroke="#9a3412" strokeWidth="0.8" />
            <line x1="5.1" y1="3.4" x2="10.9" y2="6.2" stroke="#2563eb" strokeWidth="1.2" />
          </>
        );
      case 'WebServices':
        return (
          <>
            <circle cx="8" cy="8" r="5.5" fill="#bae6fd" stroke="#0369a1" strokeWidth="0.9" />
            <ellipse cx="8" cy="8" rx="2.6" ry="5.5" fill="none" stroke="#0369a1" strokeWidth="0.7" />
            <line x1="2.5" y1="8" x2="13.5" y2="8" stroke="#0369a1" strokeWidth="0.7" />
            <circle cx="11.6" cy="4.4" r="2" fill="#4ade80" stroke="#166534" strokeWidth="0.7" />
          </>
        );
      case 'HTTPServices':
        return (
          <>
            <circle cx="8" cy="7.5" r="5.2" fill="#dcfce7" stroke="#15803d" strokeWidth="0.9" />
            <rect x="1.5" y="7.8" width="13" height="5.6" rx="1.4" fill="#2563eb" />
            <text x="2.4" y="12.2" fontSize="5.2" fontWeight="700" fill="#ffffff" fontFamily="sans-serif">
              http
            </text>
          </>
        );
      case 'WSReferences':
        return (
          <>
            <circle cx="7.6" cy="8" r="5.2" fill="#e0f2fe" stroke="#0284c7" strokeWidth="0.9" />
            <path d="M9.5,11.5 L13.8,7.2 M10.6,7.2 H13.8 V10.4" fill="none" stroke="#16a34a" strokeWidth="1.4" strokeLinecap="round" />
          </>
        );
      case 'WebSocketClients':
        return (
          <>
            <circle cx="8" cy="8" r="5.5" fill="#f0f9ff" stroke="#0369a1" strokeWidth="0.9" />
            <path d="M4.5,6.5 H11.5 L9.8,4.8 M11.5,9.5 H4.5 L6.2,11.2" fill="none" stroke="#2563eb" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'IntegrationServices':
        return (
          <>
            <rect x="2.2" y="5" width="11.6" height="6" rx="2.5" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.9" />
            <circle cx="5.2" cy="8" r="1.5" fill="#ffffff" />
            <circle cx="10.8" cy="8" r="1.5" fill="#4ade80" />
            <line x1="6.7" y1="8" x2="9.3" y2="8" stroke="#1e40af" strokeWidth="1" />
          </>
        );
      case 'PaletteColors':
        return (
          <>
            <path d="M8,2.2 C4.4,2.2 2,4.8 2,8 C2,11.2 4.6,13.6 7.8,13.6 C9.1,13.6 9.8,12.8 9.8,12 C9.8,11.2 9.4,10.8 10.2,10.5 C11.8,10.2 14,9.6 14,7.4 C14,4.5 11.4,2.2 8,2.2 Z" fill="#fef08a" stroke="#a16207" strokeWidth="0.9" />
            <circle cx="5.4" cy="6.6" r="1" fill="#ef4444" />
            <circle cx="8" cy="5.2" r="1" fill="#3b82f6" />
            <circle cx="10.8" cy="6.6" r="1" fill="#22c55e" />
            <circle cx="5.8" cy="9.8" r="1" fill="#a855f7" />
          </>
        );
      case 'StyleItems':
        return (
          <>
            <circle cx="8" cy="8" r="5.2" fill="#f87171" stroke="#475569" strokeWidth="0.8" />
            <path d="M8,2.8 A5.2,5.2 0 0,1 13.2,8 L8,8 Z" fill="#facc15" />
            <path d="M13.2,8 A5.2,5.2 0 0,1 8,13.2 L8,8 Z" fill="#4ade80" />
            <path d="M8,13.2 A5.2,5.2 0 0,1 2.8,8 L8,8 Z" fill="#60a5fa" />
            <circle cx="8" cy="8" r="1.6" fill="#ffffff" />
          </>
        );
      case 'Styles':
        return (
          <>
            <rect x="2.5" y="2" width="11" height="12" rx="0.8" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
            <text x="4.5" y="10.2" fontSize="8.5" fontWeight="700" fill="#1e293b" fontFamily="serif">
              Т
            </text>
            <rect x="4" y="11.2" width="8" height="1.6" fill="#ef4444" />
          </>
        );
      case 'Languages':
        return (
          <>
            <circle cx="8" cy="6.4" r="4.4" fill="#bae6fd" stroke="#0369a1" strokeWidth="0.8" />
            <ellipse cx="8" cy="6.4" rx="2" ry="4.4" fill="none" stroke="#0369a1" strokeWidth="0.6" />
            <rect x="1.5" y="9" width="13" height="5.2" rx="1.2" fill="#16a34a" />
            <text x="2.8" y="13.1" fontSize="5" fontWeight="700" fill="#ffffff" fontFamily="sans-serif">
              ABC
            </text>
          </>
        );
      case 'ExternalDataSources':
        return (
          <>
            <ellipse cx="7" cy="4.4" rx="4.2" ry="1.8" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.8" />
            <path d="M2.8,4.4 V11.2 C2.8,12.2 11.2,12.2 11.2,11.2 V4.4" fill="#dbeafe" stroke="#1e40af" strokeWidth="0.8" />
            <circle cx="11.8" cy="11.4" r="2.2" fill="#facc15" stroke="#a16207" strokeWidth="0.7" />
          </>
        );
      default:
        return (
          <>
            <rect x="3" y="3" width="10" height="10" rx="1.5" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.9" />
          </>
        );
    }
  };

  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
      {renderShape()}
      {isExtension && <PuzzleOverlay />}
    </svg>
  );
};
