'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Server,
  Shield,
  Users,
} from 'lucide-react';
import type { AdminUserRow, PlanTier } from '../types';
import {
  fetchAdminOverview,
  fetchAdminUsers,
  toggleAdminSource,
  triggerAdminSync,
  updateAdminUserPlanOverride,
  type AdminOverviewResponse,
} from '../lib/marketApi';

interface AdminPanelViewProps {
  onNotify: (msg: string) => void;
}

function formatTimeAgo(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({ onNotify }) => {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [syncingSlug, setSyncingSlug] = useState<string | null>(null);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [ov, usr] = await Promise.all([fetchAdminOverview(), fetchAdminUsers(userSearch)]);
      setOverview(ov);
      setUsers(usr.users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, userSearch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTriggerSync = async (slug = 'all') => {
    setSyncingSlug(slug);
    try {
      const res = await triggerAdminSync(slug);
      onNotify(
        res.alreadyQueued
          ? `Sync for ${slug} is already queued.`
          : `Queued collector sync for ${slug}.`
      );
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to queue sync.');
    } finally {
      setSyncingSlug(null);
    }
  };

  const handleToggleSource = async (slug: string, enabled: boolean) => {
    setTogglingSlug(slug);
    try {
      await toggleAdminSource(slug, enabled);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update source.');
    } finally {
      setTogglingSlug(null);
    }
  };

  const handleOverridePlan = async (userId: string, tier: string) => {
    setUpdatingUserId(userId);
    const parsed: PlanTier | null =
      tier === 'free' || tier === 'plus' || tier === 'ultimate' ? tier : null;
    try {
      await updateAdminUserPlanOverride(userId, parsed);
      onNotify('Updated user plan override.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update user plan.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="py-24 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
              Admin Panel
            </h1>
            <p className="text-xs text-[#9AA3B2]">
              Manage Latvia collector worker, source status, runs, and user plans
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-[40px] px-3 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={syncingSlug !== null}
            onClick={() => void handleTriggerSync('all')}
            className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0D11] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {syncingSlug === 'all' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>Run Full Sync</span>
          </button>
        </div>
      </div>

      {/* Overview Stats */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Active market cars"
            value={overview.stats.activeCars.toLocaleString('en-US')}
            icon={<Activity className="w-4 h-4 text-sky-300" />}
          />
          <MetricCard
            label="Total users"
            value={overview.stats.totalUsers.toLocaleString('en-US')}
            icon={<Users className="w-4 h-4 text-amber-400" />}
          />
          <MetricCard
            label="Collector worker"
            value={overview.stats.workerOnline ? 'Online' : 'Offline'}
            sub={`Heartbeat: ${formatTimeAgo(overview.stats.workerHeartbeatAt)}`}
            icon={
              <Server
                className={`w-4 h-4 ${
                  overview.stats.workerOnline ? 'text-emerald-400' : 'text-rose-400'
                }`}
              />
            }
          />
          <MetricCard
            label="Schedule"
            value={`Every ${overview.stats.intervalHours}h`}
            sub={
              overview.stats.nextScheduledRunAt
                ? `Next: ${new Date(overview.stats.nextScheduledRunAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : 'Ready'
            }
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          />
        </div>
      )}

      {/* Sources Table */}
      <section className="rounded-2xl bg-[#12161D] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
            Latvia sources
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1016] text-[#8C95A6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">Source</th>
                <th className="py-3 px-4 font-medium">Mode</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Active</th>
                <th className="py-3 px-4 font-medium">Last success</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {(overview?.sources || []).map((src) => (
                <tr key={src.slug} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#F4F5F7]">{src.displayName}</div>
                    <div className="text-[11px] text-[#7F8796]">{src.slug}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#B8C0CC]">{src.extractionMode}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-medium ${
                        src.status === 'nominal'
                          ? 'text-emerald-400'
                          : src.status === 'degraded'
                            ? 'text-rose-400'
                            : src.status === 'running'
                              ? 'text-sky-300'
                              : 'text-[#8C95A6]'
                      }`}
                    >
                      {src.status}
                    </span>
                    {src.lastError && (
                      <div className="text-[11px] text-rose-300/80 max-w-[200px] truncate">
                        {src.lastError}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F5F7]">
                    {src.activeCount.toLocaleString('en-US')}
                  </td>
                  <td className="py-3 px-4 text-[#9AA3B2]">
                    {formatTimeAgo(src.lastSuccessAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={togglingSlug === src.slug}
                        onClick={() => void handleToggleSource(src.slug, !src.enabled)}
                        className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium ${
                          src.enabled
                            ? 'border-emerald-500/30 text-emerald-300 bg-emerald-500/10'
                            : 'border-white/[0.1] text-[#9AA3B2] bg-[#1A1F29]'
                        }`}
                      >
                        {src.enabled ? 'Enabled' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        disabled={syncingSlug !== null}
                        onClick={() => void handleTriggerSync(src.slug)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#1A1F29] hover:bg-[#242B38] border border-white/[0.08] text-[11px] font-medium text-[#F4F5F7]"
                      >
                        {syncingSlug === src.slug ? 'Queuing...' : 'Sync Now'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Run History */}
      <section className="rounded-2xl bg-[#12161D] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
            Recent sync runs
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1016] text-[#8C95A6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">Target</th>
                <th className="py-3 px-4 font-medium">Trigger</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">New</th>
                <th className="py-3 px-4 font-medium text-right">Updated</th>
                <th className="py-3 px-4 font-medium text-right">Removed</th>
                <th className="py-3 px-4 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {(overview?.runs || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#7F8796]">
                    No collector runs yet.
                  </td>
                </tr>
              ) : (
                (overview?.runs || []).map((run) => (
                  <tr key={run.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-mono text-[#F4F5F7]">{run.sourceSlug}</td>
                    <td className="py-2.5 px-4 text-[#9AA3B2]">{run.triggerType}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`font-medium ${
                          run.status === 'completed'
                            ? 'text-emerald-400'
                            : run.status === 'failed'
                              ? 'text-rose-400'
                              : run.status === 'running'
                                ? 'text-sky-300'
                                : 'text-amber-300'
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-[#F4F5F7]">
                      {run.insertedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-[#B8C0CC]">
                      {run.updatedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-[#9AA3B2]">
                      {run.deactivatedCount}
                    </td>
                    <td className="py-2.5 px-4 text-[#9AA3B2]">{formatTimeAgo(run.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Users & Plans */}
      <section className="rounded-2xl bg-[#12161D] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
            Users &amp; plans
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#7F8796] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search email or name..."
              className="w-full min-h-[36px] pl-8 pr-3 rounded-xl bg-[#0D1016] border border-white/[0.09] text-xs text-[#F4F5F7] placeholder:text-[#6E7787]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1016] text-[#8C95A6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Polar plan</th>
                <th className="py-3 px-4 font-medium">Effective</th>
                <th className="py-3 px-4 font-medium text-right">Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-[#F4F5F7]">{u.name}</div>
                    <div className="text-[11px] text-[#7F8796]">{u.email}</div>
                  </td>
                  <td className="py-2.5 px-4 text-[#B8C0CC]">{u.role}</td>
                  <td className="py-2.5 px-4 text-[#9AA3B2]">
                    {u.tier} ({u.status})
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-sky-300">{u.effectiveTier}</td>
                  <td className="py-2.5 px-4 text-right">
                    <select
                      disabled={updatingUserId === u.id}
                      value={u.adminOverrideTier ?? ''}
                      onChange={(e) => void handleOverridePlan(u.id, e.target.value)}
                      className="min-h-[32px] rounded-lg bg-[#0D1016] border border-white/[0.1] px-2 text-xs text-[#F4F5F7]"
                    >
                      <option value="">Auto (Polar)</option>
                      <option value="free">Force Free</option>
                      <option value="plus">Grant Plus</option>
                      <option value="ultimate">Grant Ultimate</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

const MetricCard: React.FC<{
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
}> = ({ label, value, sub, icon }) => (
  <div className="rounded-2xl bg-[#12161D] border border-white/[0.08] p-4 space-y-1.5">
    <div className="flex items-center justify-between text-xs text-[#9AA3B2]">
      <span>{label}</span>
      {icon}
    </div>
    <div className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7] tabular-nums">
      {value}
    </div>
    {sub && <div className="text-[11px] text-[#7F8796]">{sub}</div>}
  </div>
);
