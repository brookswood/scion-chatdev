import React, { useState } from 'react';
import type { OfficeMessage } from '../types/office';

interface ActivityTickerProps {
  messages: OfficeMessage[];
  onFocusAgentId: (agentId: string) => void;
}

export const ActivityTicker: React.FC<ActivityTickerProps> = ({
  messages,
  onFocusAgentId,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  if (messages.length === 0) return null;

  return (
    <div className={`activity-ticker ${collapsed ? 'collapsed' : ''}`}>
      <div className="ticker-head">
        <span>Live Office Feed</span>
        <button
          type="button"
          className="ticker-toggle"
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? `Show (${messages.length})` : 'Hide'}
        </button>
      </div>
      {!collapsed && (
        <ul className="ticker-list">
          {messages.slice(0, 5).map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="ticker-row"
                onClick={() => {
                  const target = m.agentId || m.senderId;
                  if (target) onFocusAgentId(target);
                }}
              >
                <span className="ticker-sender">
                  {m.sender.replace(/^agent:/, '')}
                </span>
                <span className="ticker-text">{m.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
