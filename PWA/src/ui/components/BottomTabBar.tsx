import React from 'react';
import type { TransportStatus } from '../../core/connectivity/types';
import type { ApexIconName } from '../../core/registry/types';
import type { TabId } from '../../app/navigation';
import { ApexIcon } from '../icons/Icons';

export interface BottomTabBarProps {
  readonly activeTab: TabId;
  readonly onSelectTab: (tab: TabId) => void;
  readonly connectionStatus?: TransportStatus;
}

interface TabItem {
  readonly id: TabId;
  readonly label: string;
  readonly icon: ApexIconName;
}

const TAB_ITEMS: readonly TabItem[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'explore', label: 'Explore', icon: 'explore' },
  { id: 'connection', label: 'Connection', icon: 'connection' },
  { id: 'routines', label: 'Routines', icon: 'routines' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export function BottomTabBar({
  activeTab,
  onSelectTab,
  connectionStatus = 'disconnected',
}: BottomTabBarProps): React.ReactElement {
  return (
    <div className="apex-tabbar-wrap">
      <nav className="apex-tabbar" aria-label="Primary navigation">
        {TAB_ITEMS.map((item) => {
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              className="apex-tab-btn"
              data-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
            >
              <span className="apex-tab-icon-wrap">
                <ApexIcon name={item.icon} size={20} strokeWidth={isActive ? 1.9 : 1.55} />
                {item.id === 'connection' ? (
                  <span
                    className="apex-tab-dot"
                    data-status={connectionStatus}
                    aria-hidden="true"
                  />
                ) : null}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
