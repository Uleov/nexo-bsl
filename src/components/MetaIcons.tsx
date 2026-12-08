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

export const IconAttributePill: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="6" width="12" height="4" rx="2" fill="#93c5fd" stroke="#3b5998" strokeWidth="0.9" />
    <line x1="4" y1="7.2" x2="12" y2="7.2" stroke="#e0f2fe" strokeWidth="0.8" />
  </svg>
);

export const IconTabularSection: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <rect x="2" y="2.5" width="12" height="3" fill="#6488b4" stroke="#475569" strokeWidth="0.8" />
    <line x1="6" y1="5.5" x2="6" y2="13.5" stroke="#94a3b8" strokeWidth="0.8" />
    <line x1="10" y1="5.5" x2="10" y2="13.5" stroke="#94a3b8" strokeWidth="0.8" />
    <line x1="2" y1="8.2" x2="14" y2="8.2" stroke="#cbd5e1" strokeWidth="0.8" />
    <line x1="2" y1="10.8" x2="14" y2="10.8" stroke="#cbd5e1" strokeWidth="0.8" />
  </svg>
);

export const IconDimension: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <path d="M5,2 V11 H14" fill="none" stroke="#475569" strokeWidth="1.2" />
    <path d="M5,2 L3.5,4.2 M5,2 L6.5,4.2" fill="none" stroke="#475569" strokeWidth="1" />
    <path d="M14,11 L11.8,9.5 M14,11 L11.8,12.5" fill="none" stroke="#475569" strokeWidth="1" />
    <circle cx="5" cy="11" r="1.8" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.6" />
  </svg>
);

export const IconResource: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <polygon
      points="5,3 11,3 12.5,5.5 12.5,12.5 5,12.5 3.5,10 3.5,5"
      fill="#4ade80"
      stroke="#15803d"
      strokeWidth="0.9"
    />
    <polyline points="4,5.5 10.5,5.5 12.5,3.5" fill="none" stroke="#bbf7d0" strokeWidth="0.8" />
    <line x1="10.5" y1="5.5" x2="10.5" y2="12.5" stroke="#16a34a" strokeWidth="0.8" />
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

export const IconTemplateNode: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="meta-svg">
    <rect x="2" y="2.5" width="12" height="11" fill="#ffffff" stroke="#475569" strokeWidth="0.9" />
    <rect x="4.5" y="5" width="7" height="6" fill="none" stroke="#dc2626" strokeWidth="0.9" strokeDasharray="1.5,1" />
    <line x1="6" y1="7.2" x2="10" y2="7.2" stroke="#64748b" strokeWidth="0.9" />
    <line x1="6" y1="9.2" x2="10" y2="9.2" stroke="#64748b" strokeWidth="0.9" />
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
            <circle cx="8" cy="5.5" r="2.3" fill="#93c5fd" stroke="#1e40af" strokeWidth="0.8" />
            <path d="M3.5,13.5 C3.5,10 12.5,10 12.5,13.5 Z" fill="#60a5fa" stroke="#1e40af" strokeWidth="0.8" />
          </>
        );
      case 'Subsystems':
        return (
          <>
            <circle cx="8" cy="4.2" r="2.2" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="0.7" />
            <circle cx="4.5" cy="11.2" r="2.2" fill="#22c55e" stroke="#166534" strokeWidth="0.7" />
            <circle cx="11.5" cy="11.2" r="2.2" fill="#d97706" stroke="#78350f" strokeWidth="0.7" />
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
      default:
        return (
          <>
            <circle cx="8" cy="4.5" r="2" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="0.7" />
            <circle cx="4.8" cy="10.8" r="2" fill="#22c55e" stroke="#166534" strokeWidth="0.7" />
            <circle cx="11.2" cy="10.8" r="2" fill="#b45309" stroke="#78350f" strokeWidth="0.7" />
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
