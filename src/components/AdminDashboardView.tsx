import { BadgeCheck, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, formatExactDate } from '../lib/api';
import type {
  AdminAnalytics,
  AuditLogItem,
  PublicUser,
  ReportItem,
  VerificationRequestItem,
} from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface AdminDashboardViewProps {
  onToast: (msg: string) => void;
}

export function AdminDashboardView({ onToast }: AdminDashboardViewProps) {
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [users, setUsers] = useState<(PublicUser & { email?: string })[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequestItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [tab, setTab] = useState<'users' | 'reports' | 'verifications' | 'activity'>('users');

  async function load() {
    try {
      const res = await api<{
        analytics: AdminAnalytics;
        users: (PublicUser & { email?: string })[];
        reports: ReportItem[];
        verificationRequests: VerificationRequestItem[];
        auditLogs: AuditLogItem[];
      }>('/api/admin/overview');
      setAnalytics(res.analytics);
      setUsers(res.users);
      setReports(res.reports);
      setVerifications(res.verificationRequests);
      setLogs(res.auditLogs);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Admin access required');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleSuspend(uid: string) {
    try {
      await api(`/api/admin/users/${uid}/suspend`, { method: 'POST' });
      onToast('Account status updated');
      load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function toggleVerify(uid: string) {
    try {
      await api(`/api/admin/users/${uid}/verify`, { method: 'POST' });
      onToast('Verification status updated');
      load();
    } catch {
      onToast('Failed');
    }
  }

  async function resolveReport(id: string, status: 'resolved' | 'dismissed') {
    try {
      await api(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      load();
    } catch {
      onToast('Failed');
    }
  }

  async function reviewVerification(id: string, status: 'approved' | 'rejected') {
    try {
      await api(`/api/admin/verifications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      load();
    } catch {
      onToast('Failed');
    }
  }

  async function deleteReportedPost(postId: string, reportId: string) {
    try {
      await api(`/api/posts/${postId}`, { method: 'DELETE' });
      await api(`/api/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'resolved' }),
      });
      onToast('Reported post removed');
      load();
    } catch {
      onToast('Could not remove post');
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-6 h-6 text-blue-500" />
        <h2 className="font-display text-xl font-bold tracking-tight">Admin Dashboard</h2>
      </div>

      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Users', analytics.totalUsers],
            ['Online Now', analytics.activeOnline],
            ['Posts', analytics.totalPosts],
            ['Reels', analytics.totalReels],
            ['Messages', analytics.totalMessages],
            ['Profile Views', analytics.totalProfilePictureViews],
            ['Open Reports', analytics.openReports],
            ['Pending Verify', analytics.pendingVerifications],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-4"
            >
              <div className="text-xs text-slate-500">{label}</div>
              <div className="font-display text-2xl font-bold tabular-nums mt-1">{value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E] w-fit">
        {([
          ['users', 'Users'],
          ['reports', 'Reports'],
          ['verifications', 'Verifications'],
          ['activity', 'Activity Log'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar user={u} size="sm" />
                      <div>
                        <div className="font-semibold text-xs flex items-center gap-1">
                          {u.displayName}
                          {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                        </div>
                        <div className="text-[11px] text-slate-500">@{u.username} · {u.role}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{u.email || '—'}</td>
                  <td className="px-4 py-3 text-xs">
                    {u.suspended ? (
                      <span className="text-rose-600 font-semibold">Suspended</span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleVerify(u.id)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BadgeCheck className="w-3.5 h-3.5 text-blue-500" />
                      {u.isVerified ? 'Unverify' : 'Verify'}
                    </button>
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => toggleSuspend(u.id)}
                        className="h-8 px-2.5 rounded-lg border border-rose-500/40 text-rose-600 text-[11px] font-semibold cursor-pointer"
                      >
                        {u.suspended ? 'Reinstate' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] divide-y divide-slate-100 dark:divide-slate-800">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No reports in queue.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">
                    {r.targetType.toUpperCase()} · {r.targetId}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.reason} — reported by @{r.reporter?.username} · {r.status}
                  </div>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-2">
                    {r.targetType === 'post' && (
                      <button
                        type="button"
                        onClick={() => deleteReportedPost(r.targetId, r.id)}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove post
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => resolveReport(r.id, 'resolved')}
                      className="h-8 px-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveReport(r.id, 'dismissed')}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'verifications' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] divide-y divide-slate-100 dark:divide-slate-800">
          {verifications.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No verification requests.</p>
          ) : (
            verifications.map((v) => (
              <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar user={v.user} size="sm" />
                  <div>
                    <div className="text-sm font-semibold">
                      {v.user?.displayName} (@{v.user?.username})
                    </div>
                    <div className="text-xs text-slate-500">
                      {v.category} · {v.reason} · {v.status}
                    </div>
                  </div>
                </div>
                {v.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => reviewVerification(v.id, 'approved')}
                      className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewVerification(v.id, 'rejected')}
                      className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] divide-y divide-slate-100 dark:divide-slate-800">
          {logs.map((l) => (
            <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold">{l.action}</span> ·{' '}
                <span className="text-slate-500">{l.detail}</span>{' '}
                <span className="text-slate-400">by {l.actorName}</span>
              </div>
              <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                {formatExactDate(l.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
