import React, { useRef } from 'react';
import { soundFx } from '../lib/sound';

export type LauncherPrimaryTab = 'overview' | 'notes';

export interface SegmentedTabsProps {
  active: LauncherPrimaryTab;
  onChange: (tab: LauncherPrimaryTab) => void;
}

const TABS: ReadonlyArray<{ id: LauncherPrimaryTab; label: string }> = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'notes', label: 'Notas de atualização' },
];

export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({ active, onChange }) => {
  const buttonRefs = useRef<Partial<Record<LauncherPrimaryTab, HTMLButtonElement | null>>>({});

  const selectTab = (tabId: LauncherPrimaryTab) => {
    if (tabId === active) return;
    soundFx.playClick();
    onChange(tabId);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const target = TABS[nextIndex];
    buttonRefs.current[target.id]?.focus();
    selectTab(target.id);
  };

  return (
    <div
      role="tablist"
      aria-label="Seções do launcher"
      className="inline-flex items-center rounded-full border border-[var(--hair-soft)] bg-[#140A0B]/90 p-1 shadow-[inset_0_1px_0_rgba(245,210,118,0.06)]"
    >
      {TABS.map((tab, index) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            id={`launcher-tab-${tab.id}`}
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={[
              'relative inline-flex flex-col items-center justify-center rounded-full px-5 py-2 text-xs font-semibold tracking-[0.06em] whitespace-nowrap cursor-pointer',
              'transition-colors duration-200 motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] focus-visible:ring-offset-2 focus-visible:ring-offset-[#140A0B]',
              isActive
                ? 'bg-[#2B080A] text-[#F5D276] shadow-[inset_0_0_0_1px_rgba(216,155,53,0.34)]'
                : 'text-[#C2B6AA] hover:bg-[#1E0A0C]/70 hover:text-[#F3EDE2]',
            ].join(' ')}
          >
            <span className="leading-none">{tab.label}</span>
            <span
              aria-hidden="true"
              className={[
                'absolute bottom-[3px] h-[2px] w-8 rounded-full bg-[#D89B35] transition-opacity duration-200 motion-reduce:transition-none',
                isActive ? 'opacity-100' : 'opacity-0',
              ].join(' ')}
            />
          </button>
        );
      })}
    </div>
  );
};
