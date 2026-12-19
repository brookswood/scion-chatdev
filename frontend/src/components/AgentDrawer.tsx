import React, { useState } from 'react';
import type { OfficeAgent } from '../types/office';

interface AgentDrawerProps {
  agent: OfficeAgent | null;
  mode: 'live' | 'demo';
  allowSendMessage: boolean;
  onClose: () => void;
  onSendMessage: (agent: OfficeAgent, text: string) => Promise<void>;
}

function formatTime(iso: string): string {
  if (!iso || iso.startsWith('0001-01-01')) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AgentDrawer: React.FC<AgentDrawerProps> = ({
  agent,
  mode,
  allowSendMessage,
  onClose,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (!agent) return null;

  const handleSubmit: React.FormEventHandler = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      await onSendMessage(agent, text);
      setDraft('');
      setFeedback({
        kind: 'ok',
        text: mode === 'demo' ? 'Delivered to demo agent' : 'Sent via Scion messaging',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to send message',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className="agent-drawer" aria-label="Agent details">
      <div className="drawer-header">
        <div className="drawer-title-group">
          <span
            className="role-avatar-chip"
            style={{ background: agent.accentColor }}
          >
            {agent.roleLabel.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h2>{agent.roleLabel}</h2>
            <div className="mono small muted">{agent.name}</div>
          </div>
        </div>
        <button
          type="button"
          className="icon-close"
          onClick={onClose}
          aria-label="Close panel"
        >
          ✕
        </button>
      </div>

      <div className="drawer-badges">
        <span className={`pill status-${agent.officeStatus}`}>
          {agent.officeStatus}
        </span>
        <span className="pill neutral">{agent.department.replace('_', ' ')}</span>
        {agent.runCount > 1 && (
          <span className="pill neutral">{agent.runCount} runs in role</span>
        )}
      </div>

      <div className="drawer-actions">
        {agent.scionUrl && (
          <a
            href={agent.scionUrl}
            target="_blank"
            rel="noreferrer"
            className="primary-link-btn"
          >
            Open Terminal &amp; Logs in Scion ↗
          </a>
        )}
      </div>

      <section className="drawer-section">
        <h3>Scion Runtime</h3>
        <dl className="meta-grid">
          <dt>Phase / Activity</dt>
          <dd className="mono">
            {agent.phase}
            {agent.activity ? ` · ${agent.activity}` : ''}
          </dd>
          <dt>Template</dt>
          <dd className="mono">{agent.template || '—'}</dd>
          <dt>Harness / Model</dt>
          <dd className="mono">
            {agent.harness || '—'}
            {agent.model ? ` · ${agent.model}` : ''}
          </dd>
          <dt>Container</dt>
          <dd className="mono">{agent.containerStatus || '—'}</dd>
          <dt>Updated</dt>
          <dd>{formatTime(agent.updatedAt)}</dd>
        </dl>
      </section>

      <section className="drawer-section">
        <h3>Recent Speech &amp; Messages</h3>
        {agent.recentMessages.length === 0 ? (
          <p className="muted small">
            No recent Scion messages recorded for this agent yet.
          </p>
        ) : (
          <ul className="message-list">
            {agent.recentMessages.map((m) => (
              <li key={m.id} className="message-item">
                <div className="message-meta">
                  <span className="mono">{m.sender.replace(/^agent:/, '')}</span>
                  <span>{formatTime(m.createdAt)}</span>
                </div>
                <p>{m.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {allowSendMessage && (
        <section className="drawer-section drawer-composer">
          <h3>Quick Nudge</h3>
          <form onSubmit={handleSubmit}>
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${agent.roleLabel} via Scion…`}
            />
            <div className="composer-footer">
              <span className="muted tiny">
                Full thread &amp; approvals live in Scion
              </span>
              <button
                type="submit"
                className="send-btn"
                disabled={sending || !draft.trim()}
              >
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
            {feedback && (
              <div className={`feedback ${feedback.kind}`}>{feedback.text}</div>
            )}
          </form>
        </section>
      )}
    </aside>
  );
};
