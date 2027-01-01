import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  BarChart3,
  Eye,
  EyeOff,
  Globe2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { GlobalAuthGuide } from './GlobalAuthGuide';
import {
  formatRelativeTime,
  ROLE_LABELS,
  validateSponsorSlot,
} from '../utils/platformLogic';
import type {
  AdminAuditLog,
  EcosystemPresenceState,
  FeedPost,
  InquiryStatus,
  MemberProfile,
  PartnerInquiry,
  PlatformSettings,
  SponsorSlot,
  SponsorTier,
  UserRole,
} from '../types/platform';

interface AdminViewProps {
  isAdmin: boolean;
  adminEmail: string;
  members: MemberProfile[];
  posts: FeedPost[];
  settings: PlatformSettings;
  ecosystem: EcosystemPresenceState;
  sponsorSlots: SponsorSlot[];
  partnerInquiries: PartnerInquiry[];
  auditLogs: AdminAuditLog[];
  onSaveSettings: (next: PlatformSettings) => Promise<void>;
  onSaveSponsor: (slot: Omit<SponsorSlot, 'slotId' | 'createdAtMs' | 'updatedAtMs'> & { slotId?: string }) => Promise<void>;
  onDeleteSponsor: (slotId: string, sponsorName: string) => Promise<void>;
  onUpdateInquiryStatus: (inquiryId: string, status: InquiryStatus) => Promise<void>;
  onUpdatePostFlags: (postId: string, flags: { isFeatured?: boolean; isHidden?: boolean }) => Promise<void>;
  onDeletePost: (postId: string, title: string) => Promise<void>;
  onUpdateMemberFlags: (
    userId: string,
    displayName: string,
    flags: { role?: UserRole; isVerifiedMember?: boolean; isSuspended?: boolean },
  ) => Promise<void>;
  onSyncWebNow: () => Promise<void>;
  onOpenPostDetail: (post: FeedPost) => void;
  onOpenProfile?: (userId: string) => void;
  onOpenAuth: () => void;
  analyticsPanel?: React.ReactNode;
}

type AdminTab = 'overview' | 'analytics' | 'users' | 'posts' | 'ecosystem' | 'revenue' | 'auth' | 'security';

export function AdminView({
  isAdmin,
  adminEmail,
  members,
  posts,
  settings,
  ecosystem,
  sponsorSlots,
  partnerInquiries,
  auditLogs,
  onSaveSettings,
  onSaveSponsor,
  onDeleteSponsor,
  onUpdateInquiryStatus,
  onUpdatePostFlags,
  onDeletePost,
  onUpdateMemberFlags,
  onSyncWebNow,
  onOpenPostDetail,
  onOpenProfile,
  onOpenAuth,
  analyticsPanel,
}: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberTypeFilter, setMemberTypeFilter] = useState<'all' | 'real' | 'seed' | 'virtual'>('all');
  const [postSearch, setPostSearch] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Local settings draft
  const [thresholdDraft, setThresholdDraft] = useState(String(settings.autoSunsetThreshold || 5000));
  const [curatedProfiles, setCuratedProfiles] = useState(settings.curatedProfilesEnabled);
  const [curatedThreads, setCuratedThreads] = useState(settings.curatedThreadsEnabled);
  const [sponsorsEnabled, setSponsorsEnabled] = useState(settings.sponsoredSlotsEnabled);
  const [bannerDraft, setBannerDraft] = useState(settings.maintenanceBanner || '');

  // Sponsor form
  const [sponsorName, setSponsorName] = useState('');
  const [headline, setHeadline] = useState('');
  const [description, setDescription] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Explore');
  const [ctaUrl, setCtaUrl] = useState('https://');
  const [tier, setTier] = useState<SponsorTier>('partner');
  const [sponsorError, setSponsorError] = useState('');

  useEffect(() => {
    setThresholdDraft(String(settings.autoSunsetThreshold || 5000));
    setCuratedProfiles(settings.curatedProfilesEnabled);
    setCuratedThreads(settings.curatedThreadsEnabled);
    setSponsorsEnabled(settings.sponsoredSlotsEnabled);
    setBannerDraft(settings.maintenanceBanner || '');
  }, [settings]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberTypeFilter === 'real' && (m.userId.startsWith('seed_') || m.userId.startsWith('web_'))) return false;
      if (memberTypeFilter === 'seed' && !m.userId.startsWith('seed_')) return false;
      if (memberTypeFilter === 'virtual' && !m.userId.startsWith('web_')) return false;
      return q ? `${m.displayName} ${m.handle} ${m.role} ${m.focus}`.toLowerCase().includes(q) : true;
    });
  }, [members, memberSearch, memberTypeFilter]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    return posts.filter((p) =>
      q ? `${p.title} ${p.authorName} ${p.category} ${p.source || ''}`.toLowerCase().includes(q) : true,
    );
  }, [posts, postSearch]);

  const realPostsCount = useMemo(() => posts.filter((p) => p.source === 'cloud').length, [posts]);
  const samplePostsCount = useMemo(() => posts.filter((p) => p.source === 'seed').length, [posts]);
  const webPostsCount = useMemo(() => posts.filter((p) => p.source === 'web').length, [posts]);
  const seedMembersCount = useMemo(() => members.filter((m) => m.userId.startsWith('seed_')).length, [members]);
  const virtualMembersCount = useMemo(() => members.filter((m) => m.userId.startsWith('web_')).length, [members]);
  const totalEngagement = useMemo(
    () => posts.reduce((acc, p) => acc + Math.max(0, p.likesCount || 0) + Math.max(0, p.commentsCount || 0), 0),
    [posts],
  );
  const roleBreakdown = useMemo(() => {
    const total = Math.max(1, members.length);
    return [
      { label: 'Founders', count: members.filter((m) => m.role === 'founder').length, pct: Math.round((members.filter((m) => m.role === 'founder').length / total) * 100), color: 'bg-[#0B0B0B]' },
      { label: 'Investors', count: members.filter((m) => m.role === 'investor').length, pct: Math.round((members.filter((m) => m.role === 'investor').length / total) * 100), color: 'bg-[#B3001B]' },
      { label: 'Beginners', count: members.filter((m) => m.role === 'beginner').length, pct: Math.round((members.filter((m) => m.role === 'beginner').length / total) * 100), color: 'bg-zinc-400' },
    ];
  }, [members]);
  const contentBreakdown = useMemo(() => {
    const total = Math.max(1, posts.length);
    const items = [
      { label: 'Pitches', count: posts.filter((p) => p.category === 'pitch').length, color: 'bg-[#B3001B]' },
      { label: 'Builds', count: posts.filter((p) => p.category === 'build_log').length, color: 'bg-[#0B0B0B]' },
      { label: 'Wealth Joint', count: posts.filter((p) => p.category === 'thesis').length, color: 'bg-zinc-700' },
      { label: 'Q&A', count: posts.filter((p) => p.category === 'question').length, color: 'bg-zinc-400' },
    ];
    return items.map((item) => ({ ...item, pct: Math.round((item.count / total) * 100) }));
  }, [posts]);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-3xl shadow-rupal-md p-8 sm:p-12 text-center space-y-4">
        <div className="w-14 h-14 rounded-3xl bg-[#F5F5F7] flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7 text-[#B3001B]" aria-hidden="true" />
        </div>
        <h1 className="font-display font-extrabold text-2xl text-[#0B0B0B]">Admin Access Required</h1>
        <p className="text-sm text-zinc-600 max-w-md mx-auto">
          The Core Joint Admin Console is restricted strictly to the verified Rupal Technologies Limited administrator account.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-dark hover:bg-[#B3001B] transition-colors cursor-pointer"
        >
          Sign In as Admin
        </button>
      </div>
    );
  }

  const handleSaveEcosystem = async () => {
    setFeedback('');
    setSavingSettings(true);
    try {
      const parsedThreshold = Math.max(100, Math.min(1_000_000, Math.floor(Number(thresholdDraft) || 5000)));
      await onSaveSettings({
        autoSunsetThreshold: parsedThreshold,
        curatedProfilesEnabled: curatedProfiles,
        curatedThreadsEnabled: curatedThreads,
        sponsoredSlotsEnabled: sponsorsEnabled,
        maintenanceBanner: bannerDraft.trim(),
      });
      setFeedback('Platform settings saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateSponsorSlot({ sponsorName, headline, description, ctaLabel, ctaUrl, tier });
    if (!check.ok) {
      setSponsorError(check.error || 'Check sponsor fields.');
      return;
    }
    setSponsorError('');
    try {
      await onSaveSponsor({
        sponsorName: sponsorName.trim(),
        headline: headline.trim(),
        description: description.trim(),
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
        tier,
        active: true,
      });
      setSponsorName('');
      setHeadline('');
      setDescription('');
      setCtaLabel('Explore');
      setCtaUrl('https://');
      setFeedback('Sponsor slot published.');
    } catch (err) {
      setSponsorError(err instanceof Error ? err.message : 'Unable to save sponsor slot.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Header */}
      <section className="bg-[#0B0B0B] text-white rounded-3xl shadow-rupal-lg p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
            <Shield className="w-3.5 h-3.5 text-[#B3001B]" aria-hidden="true" />
            Rupal Technologies Limited · Admin Control Console
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
            Core Joint Operations
          </h1>
          <p className="text-xs text-zinc-400">Signed in as {adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            setSyncing(true);
            try {
              await onSyncWebNow();
              setFeedback('Feed updated.');
            } finally {
              setSyncing(false);
            }
          }}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{syncing ? 'Updating...' : 'Update Feed'}</span>
        </button>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1.5 bg-white rounded-2xl shadow-rupal-sm overflow-x-auto no-scrollbar">
        {([
          ['overview', 'Dashboard'],
          ['analytics', 'Analytics'],
          ['users', `Users (${members.length})`],
          ['posts', `Posts (${posts.length})`],
          ['ecosystem', '5k Sunset'],
          ['revenue', `Revenue (${partnerInquiries.length})`],
          ['auth', 'Global Auth'],
          ['security', 'Audit & Security'],
        ] as Array<[AdminTab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              tab === id ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'text-zinc-600 hover:text-[#0B0B0B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-2xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B]">
          {feedback}
        </div>
      )}

      {/* Dashboard Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-rupal-sm space-y-1">
              <p className="text-[11px] font-semibold text-zinc-500">Real Members</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
                {ecosystem.realUsersCount}
              </p>
              <p className="text-[11px] text-zinc-400">
                +{seedMembersCount} sample · +{virtualMembersCount} community
              </p>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-rupal-sm space-y-1">
              <p className="text-[11px] font-semibold text-zinc-500">Total Posts</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#B3001B] tabular-nums">
                {posts.length}
              </p>
              <p className="text-[11px] text-zinc-400">
                {realPostsCount} member · {webPostsCount} web · {samplePostsCount} sample
              </p>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-rupal-sm space-y-1">
              <p className="text-[11px] font-semibold text-zinc-500">Total Engagement</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
                {totalEngagement.toLocaleString()}
              </p>
              <p className="text-[11px] text-zinc-400">Upvotes &amp; replies combined</p>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-rupal-sm space-y-1">
              <p className="text-[11px] font-semibold text-zinc-500">Revenue Pipeline</p>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B0B0B] tabular-nums">
                {sponsorSlots.filter((s) => s.active).length} / {partnerInquiries.filter((i) => i.status === 'new').length}
              </p>
              <p className="text-[11px] text-zinc-400">Active sponsors / New inquiries</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Community Composition Chart */}
            <div className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#0B0B0B] inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                  <span>Community Composition</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                >
                  Manage
                </button>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F5F5F7]">
                {roleBreakdown.map((item) => (
                  <div
                    key={`stack_${item.label}`}
                    className={`h-full ${item.color} transition-all`}
                    style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                    title={`${item.label}: ${item.count} (${item.pct}%)`}
                  />
                ))}
              </div>
              <div className="space-y-3">
                {roleBreakdown.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0B0B0B]">{item.label}</span>
                      <span className="font-mono text-zinc-500 tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F5F5F7] overflow-hidden">
                      <div className={`h-full rounded-full ${item.color} transition-all`} style={{ width: `${Math.max(3, item.pct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Content Mix Chart */}
            <div className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#0B0B0B] inline-flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                  <span>Content Mix</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('posts')}
                  className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                >
                  Moderate
                </button>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F5F5F7]">
                {contentBreakdown.map((item) => (
                  <div
                    key={`cstack_${item.label}`}
                    className={`h-full ${item.color} transition-all`}
                    style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                    title={`${item.label}: ${item.count} (${item.pct}%)`}
                  />
                ))}
              </div>
              <div className="space-y-3">
                {contentBreakdown.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0B0B0B]">{item.label}</span>
                      <span className="font-mono text-zinc-500 tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F5F5F7] overflow-hidden">
                      <div className={`h-full rounded-full ${item.color} transition-all`} style={{ width: `${Math.max(3, item.pct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 5k Auto-Sunset Gauge */}
          <div className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-[#0B0B0B]">
                  5,000 Real-User Auto-Sunset Progress
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">{ecosystem.stageLabel}</p>
              </div>
              <span className="font-mono text-sm font-bold text-[#B3001B] tabular-nums">
                {ecosystem.realUsersCount.toLocaleString()} / {ecosystem.threshold.toLocaleString()} ({ecosystem.progressPct}%)
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="w-full h-3.5 rounded-full bg-[#F5F5F7] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#B3001B] transition-all"
                  style={{ width: `${Math.max(2, ecosystem.progressPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                <span>0% Launch</span>
                <span>20% Taper</span>
                <span>50% Halfway</span>
                <span>80% Final</span>
                <span>100% Organic</span>
              </div>
            </div>
            <p className="text-xs text-zinc-600">
              Current sample profile visibility:{' '}
              <strong>{Math.round(ecosystem.sampleVisibilityRatio * 100)}%</strong>. As real members sign up, sample profiles smoothly taper and automatically retire at {ecosystem.threshold.toLocaleString()} real members.
            </p>
          </div>

          {/* Live Activity Pulse + Global Auth Status */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#0B0B0B] inline-flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                  <span>Live Activity Pulse</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('posts')}
                  className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                >
                  All posts
                </button>
              </div>
              {posts.length === 0 ? (
                <p className="text-xs text-zinc-500">Waiting for community posts.</p>
              ) : (
                <div className="space-y-2">
                  {posts.slice(0, 4).map((p) => (
                    <button
                      key={`pulse_${p.postId}`}
                      type="button"
                      onClick={() => onOpenPostDetail(p)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F5F7] hover:shadow-rupal-xs transition-all text-left cursor-pointer group"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0B0B0B] truncate group-hover:text-[#B3001B]">
                          {p.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {p.authorName} · {p.source === 'web' ? p.sourceName || 'Web' : 'Core Joint'} · {formatRelativeTime(p.createdAtMs)}
                        </p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#B3001B] shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              {auditLogs.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    Latest Admin Actions
                  </p>
                  {auditLogs.slice(0, 3).map((log) => (
                    <div key={`p_log_${log.logId}`} className="flex items-center justify-between gap-2 text-xs text-zinc-600">
                      <span className="truncate font-medium">{log.summary}</span>
                      <span className="text-[11px] text-zinc-400 shrink-0 tabular-nums">{formatRelativeTime(log.createdAtMs)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0B0B0B] text-white rounded-3xl shadow-rupal-dark p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#B3001B] flex items-center justify-center shadow-rupal-crimson">
                  <Globe2 className="w-5 h-5 text-white" aria-hidden="true" />
                </div>
                <h2 className="font-display font-bold text-base text-white">
                  Global Auth Setup
                </h2>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Guest access is disabled. Follow the 5-step checklist to authorize production domains, Google OAuth consent, and email templates worldwide.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('auth')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#0B0B0B] text-xs font-bold hover:bg-[#B3001B] hover:text-white transition-all cursor-pointer"
              >
                <span>Open Global Auth Guide</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {([
              ['users', 'Manage Users', `${members.length} profiles`],
              ['posts', 'Moderate Posts', `${posts.length} threads`],
              ['revenue', 'Partner & Revenue', `${partnerInquiries.length} inquiries`],
              ['auth', 'Global Auth', '5-step rollout'],
            ] as Array<[AdminTab, string, string]>).map(([target, label, sub]) => (
              <button
                key={target}
                type="button"
                onClick={() => setTab(target)}
                className="bg-white rounded-2xl shadow-rupal-sm hover:shadow-rupal-md transition-all p-4 text-left space-y-1 cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-xs text-[#0B0B0B] group-hover:text-[#B3001B] transition-colors">
                    {label}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#B3001B]" aria-hidden="true" />
                </div>
                <p className="text-[11px] text-zinc-500">{sub}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full Platform Analytics (Admin Only) */}
      {tab === 'analytics' && (
        <div>
          {analyticsPanel || (
            <div className="bg-white rounded-3xl shadow-rupal-sm p-8 text-center text-xs text-zinc-500">
              Platform analytics are ready inside this admin console.
            </div>
          )}
        </div>
      )}

      {/* Users */}
      {tab === 'users' && (
        <section className="bg-white rounded-3xl shadow-rupal-sm p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members by name, handle, or role..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
            />
            <div className="flex items-center gap-1 p-1 bg-[#F5F5F7] rounded-2xl shrink-0 overflow-x-auto no-scrollbar">
              {([
                ['all', 'All'],
                ['real', 'Real'],
                ['seed', 'Sample'],
                ['virtual', 'Virtual'],
              ] as Array<['all' | 'real' | 'seed' | 'virtual', string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMemberTypeFilter(val)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                    memberTypeFilter === val ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredMembers.map((m) => {
              const isSeed = m.userId.startsWith('seed_');
              const isVirtual = m.userId.startsWith('web_');
              return (
                <div
                  key={m.userId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F5F5F7]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(m.userId)}
                    className={`flex items-center gap-3 min-w-0 text-left ${onOpenProfile ? 'cursor-pointer group' : ''}`}
                  >
                    <Avatar name={m.displayName} src={m.avatarUrl} role={m.role} size="md" />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B0B0B] truncate flex items-center gap-1.5 group-hover:text-[#B3001B] transition-colors">
                        <span>{m.displayName}</span>
                        {m.isVerifiedMember && <BadgeCheck className="w-3.5 h-3.5 text-[#B3001B]" />}
                        {isSeed && <span className="text-[10px] font-medium text-zinc-400">Sample</span>}
                        {isVirtual && <span className="text-[10px] font-medium text-zinc-400">Virtual</span>}
                        {m.isSuspended && <span className="text-[10px] font-bold text-[#B3001B]">Suspended</span>}
                      </p>
                      <p className="text-xs text-zinc-500 truncate">
                        @{m.handle} · {ROLE_LABELS[m.role]}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => onOpenProfile(m.userId)}
                        className="px-3 py-1.5 rounded-xl bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:text-[#B3001B] cursor-pointer"
                      >
                        View Profile
                      </button>
                    )}
                    {!isSeed && !isVirtual && (
                      <>
                        <select
                          value={m.role}
                          onChange={(e) =>
                            onUpdateMemberFlags(m.userId, m.displayName, { role: e.target.value as UserRole })
                          }
                          aria-label={`Change role for ${m.displayName}`}
                          className="px-2.5 py-1.5 rounded-xl bg-white text-xs font-semibold shadow-rupal-xs"
                        >
                          <option value="founder">Founder</option>
                          <option value="investor">Investor</option>
                          <option value="beginner">Beginner</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMemberFlags(m.userId, m.displayName, {
                              isVerifiedMember: !m.isVerifiedMember,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            m.isVerifiedMember ? 'bg-[#B3001B] text-white' : 'bg-white text-[#0B0B0B] shadow-rupal-xs'
                          }`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{m.isVerifiedMember ? 'Verified' : 'Verify'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMemberFlags(m.userId, m.displayName, { isSuspended: !m.isSuspended })
                          }
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            m.isSuspended ? 'bg-[#0B0B0B] text-white' : 'bg-white text-zinc-700 shadow-rupal-xs'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{m.isSuspended ? 'Restore' : 'Suspend'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Posts Moderation */}
      {tab === 'posts' && (
        <section className="bg-white rounded-3xl shadow-rupal-sm p-4 sm:p-6 space-y-4">
          <input
            type="search"
            value={postSearch}
            onChange={(e) => setPostSearch(e.target.value)}
            placeholder="Search posts by title, author, or source..."
            className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
          />
          <div className="space-y-2.5">
            {filteredPosts.slice(0, 40).map((p) => {
              const isCloud = p.source === 'cloud';
              return (
                <div
                  key={p.postId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F5F5F7]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenPostDetail(p)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <p className="font-display font-bold text-sm text-[#0B0B0B] truncate group-hover:text-[#B3001B]">
                      {p.title}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      {p.authorName} · {p.source || 'cloud'} · {formatRelativeTime(p.createdAtMs)}
                      {p.isFeatured ? ' · Featured' : ''}
                      {p.isHidden ? ' · Hidden' : ''}
                    </p>
                  </button>
                  {isCloud && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdatePostFlags(p.postId, { isFeatured: !p.isFeatured })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                          p.isFeatured ? 'bg-[#B3001B] text-white' : 'bg-white text-[#0B0B0B] shadow-rupal-xs'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{p.isFeatured ? 'Featured' : 'Feature'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePostFlags(p.postId, { isHidden: !p.isHidden })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white text-xs font-semibold text-zinc-700 shadow-rupal-xs cursor-pointer"
                      >
                        {p.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{p.isHidden ? 'Show' : 'Hide'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePost(p.postId, p.title)}
                        aria-label={`Delete ${p.title}`}
                        className="p-1.5 rounded-xl bg-white text-[#B3001B] shadow-rupal-xs hover:bg-[#B3001B] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Ecosystem & 5k Sunset Controls */}
      {tab === 'ecosystem' && (
        <section className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-7 space-y-5">
          <div>
            <h2 className="font-display font-bold text-lg text-[#0B0B0B]">
              Virtual / Sample Ecosystem & Auto-Sunset Controls
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Keep Core Joint lively during early growth using transparently labeled sample profiles and connected community threads. They automatically taper and retire once real signups hit your threshold.
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F5F7] cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0B0B0B]">Curated Starter Profiles</p>
                <p className="text-xs text-zinc-500">Show transparently labeled sample profiles in People & Directory</p>
              </div>
              <input
                type="checkbox"
                checked={curatedProfiles}
                onChange={(e) => setCuratedProfiles(e.target.checked)}
                className="w-4 h-4 accent-[#B3001B]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F5F7] cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0B0B0B]">Curated Starter Threads</p>
                <p className="text-xs text-zinc-500">Include sample pitches, build logs, and Q&A until auto-sunset retires them</p>
              </div>
              <input
                type="checkbox"
                checked={curatedThreads}
                onChange={(e) => setCuratedThreads(e.target.checked)}
                className="w-4 h-4 accent-[#B3001B]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F5F7] cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0B0B0B]">Sponsor / Partner Right-Rail Slot</p>
                <p className="text-xs text-zinc-500">Display one clearly labeled sponsor card without interrupting the feed</p>
              </div>
              <input
                type="checkbox"
                checked={sponsorsEnabled}
                onChange={(e) => setSponsorsEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#B3001B]"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Auto-Sunset Real User Threshold</span>
              <input
                type="number"
                min={100}
                max={1000000}
                value={thresholdDraft}
                onChange={(e) => setThresholdDraft(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm font-mono outline-none focus:bg-white focus:shadow-rupal-xs"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Optional Notice Banner</span>
              <input
                type="text"
                value={bannerDraft}
                onChange={(e) => setBannerDraft(e.target.value)}
                placeholder="Leave blank to hide"
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none focus:bg-white focus:shadow-rupal-xs"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleSaveEcosystem}
            disabled={savingSettings}
            className="px-6 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer disabled:opacity-60"
          >
            {savingSettings ? 'Saving...' : 'Save Ecosystem Controls'}
          </button>
        </section>
      )}

      {/* Revenue & Sponsors */}
      {tab === 'revenue' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateSponsor}
            className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-[#0B0B0B] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
              Add Transparent Sponsor Slot
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={sponsorName}
                onChange={(e) => setSponsorName(e.target.value)}
                placeholder="Sponsor / Partner Name"
                className="px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none"
              />
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as SponsorTier)}
                className="px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none"
              >
                <option value="partner">Partner</option>
                <option value="featured">Featured</option>
                <option value="pro_spotlight">Pro Spotlight</option>
              </select>
            </div>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Short headline (e.g. Cloud credits for early founders)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Clear 1-2 sentence value proposition..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none resize-none"
            />
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Button label"
                className="px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none"
              />
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://partner.example"
                className="px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] text-sm outline-none"
              />
            </div>
            {sponsorError && <p role="alert" className="text-xs text-[#B3001B]">{sponsorError}</p>}
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] cursor-pointer"
            >
              Publish Sponsor Slot
            </button>
          </form>

          <section className="bg-white rounded-3xl shadow-rupal-sm p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#0B0B0B]">Active Sponsor Slots</h3>
            {sponsorSlots.length === 0 ? (
              <p className="text-xs text-zinc-500">No sponsor slots added yet.</p>
            ) : (
              sponsorSlots.map((slot) => (
                <div key={slot.slotId} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F5F5F7]">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#0B0B0B] truncate">
                      {slot.sponsorName} · <span className="text-[#B3001B]">{slot.active ? 'Live' : 'Paused'}</span>
                    </p>
                    <p className="text-xs text-zinc-600 truncate">{slot.headline}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSaveSponsor({ ...slot, active: !slot.active })}
                      className="px-3 py-1.5 rounded-xl bg-white text-xs font-semibold shadow-rupal-xs cursor-pointer"
                    >
                      {slot.active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSponsor(slot.slotId, slot.sponsorName)}
                      className="p-1.5 rounded-xl bg-white text-[#B3001B] shadow-rupal-xs cursor-pointer"
                      aria-label={`Delete sponsor ${slot.sponsorName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="bg-white rounded-3xl shadow-rupal-sm p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#0B0B0B]">Partner & Pro Inquiries</h3>
            {partnerInquiries.length === 0 ? (
              <p className="text-xs text-zinc-500">No partner inquiries submitted yet.</p>
            ) : (
              partnerInquiries.map((inq) => (
                <div key={inq.inquiryId} className="p-4 rounded-2xl bg-[#F5F5F7] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0B0B0B]">
                        {inq.contactName} {inq.companyName ? `· ${inq.companyName}` : ''}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {inq.contactEmail} · {inq.plan.replace('_', ' ')} · {formatRelativeTime(inq.createdAtMs)}
                      </p>
                    </div>
                    <select
                      value={inq.status}
                      onChange={(e) => onUpdateInquiryStatus(inq.inquiryId, e.target.value as InquiryStatus)}
                      className="px-3 py-1.5 rounded-xl bg-white text-xs font-semibold shadow-rupal-xs"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <p className="text-xs text-zinc-700 leading-relaxed">{inq.message}</p>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* Global Authentication Guide */}
      {tab === 'auth' && (
        <section className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-7">
          <GlobalAuthGuide />
        </section>
      )}

      {/* Audit & Security */}
      {tab === 'security' && (
        <div className="space-y-4">
          <section className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-3">
            <h2 className="font-display font-bold text-base text-[#0B0B0B]">Core Joint Security Posture</h2>
            <ul className="space-y-2 text-xs text-zinc-700">
              <li>• Admin actions enforced both in UI and server-side database rules for verified admin email.</li>
              <li>• Safe file upload allow-list blocks executable, script, HTML, and SVG files across posts and chat.</li>
              <li>• Private chat messages and file attachments strictly restricted to the two conversation participants.</li>
              <li>• Community reply loading uses a strict allow-list across connected forums (Founder Forum, Builder Community, Maker Circle, Open Source).</li>
              <li>• API rate limiting, security headers, 512 KB payload cap, and sanitized error reporting active.</li>
            </ul>
          </section>

          <section className="bg-white rounded-3xl shadow-rupal-sm p-5 sm:p-6 space-y-3">
            <h2 className="font-display font-bold text-base text-[#0B0B0B]">Recent Admin Audit Log</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-zinc-500">No admin actions logged yet.</p>
            ) : (
              <div className="space-y-2">
                {auditLogs.map((log) => (
                  <div key={log.logId} className="p-3 rounded-2xl bg-[#F5F5F7] text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0B0B0B]">{log.action}</span>
                      <span className="text-zinc-500 tabular-nums">{formatRelativeTime(log.createdAtMs)}</span>
                    </div>
                    <p className="text-zinc-700">{log.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
