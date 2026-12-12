'use client';

import type { KeyboardEvent } from 'react';
import { TABS } from './tabs';
import type { SettingsTab } from './types';

/** Responsive tabs: horizontal scrollable pills on mobile, sticky sidebar on desktop. */
export default function SettingsTabList({
  activeTab,
  dirtyByTab,
  onSelectTab,
}: {
  activeTab: SettingsTab;
  dirtyByTab: Record<SettingsTab, boolean>;
  onSelectTab: (next: SettingsTab) => void;
}) {
  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
      return;
    }
    e.preventDefault();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    onSelectTab(nextTab.id);
    document.getElementById(`settings-tab-${nextTab.id}`)?.focus();
  };

  return (
    <div className="lg:w-64 shrink-0">
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-2 shadow-sm lg:sticky lg:top-8">
        <div
          role="tablist"
          aria-label="Store settings sections"
          className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-0.5 lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            const isDirty = dirtyByTab[tab.id];
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                id={`settings-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`settings-panel-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`shrink-0 lg:w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] ${
                  isSelected
                    ? 'bg-zinc-900 text-white dark:bg-zinc-800 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="hidden lg:block absolute left-0 top-2 bottom-2 w-1 bg-[#C5A059] rounded-r-full"
                  />
                )}
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    size={15}
                    className={isSelected ? 'text-[#C5A059]' : 'text-zinc-400'}
                    aria-hidden="true"
                  />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </span>
                {isDirty && (
                  <span
                    title="Unsaved changes"
                    aria-label="Unsaved changes"
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
