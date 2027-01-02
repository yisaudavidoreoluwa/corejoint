import { useState } from 'react';
import { Check, MessageCircle, UserPlus, X } from 'lucide-react';
import { Avatar } from './Avatar';
import {
  filterMembers,
  getConnectionStateForMember,
  ROLE_LABELS,
} from '../utils/platformLogic';
import type { ConnectionRecord, MemberProfile, UserRole } from '../types/platform';

interface PeopleViewProps {
  members: MemberProfile[];
  connections: ConnectionRecord[];
  currentUserId: string;
  searchQuery: string;
  onSendConnection: (member: MemberProfile, note: string) => Promise<void>;
  onRespondConnection: (connectionId: string, status: 'accepted' | 'declined') => Promise<void>;
  onOpenProfile: (userId: string) => void;
  onMessageMember?: (member: MemberProfile) => void;
}

const ROLE_TABS: { value: UserRole | 'all'; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'investor', label: 'Investors' },
  { value: 'founder', label: 'Founders' },
  { value: 'beginner', label: 'Beginners' },
];

export function PeopleView({
  members,
  connections,
  currentUserId,
  searchQuery,
  onSendConnection,
  onRespondConnection,
  onOpenProfile,
  onMessageMember,
}: PeopleViewProps) {
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [targetMember, setTargetMember] = useState<MemberProfile | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const visibleMembers = filterMembers(
    members.filter((m) => m.userId !== currentUserId),
    roleFilter,
    searchQuery,
  );

  const handleConfirmConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember) return;
    setSending(true);
    try {
      await onSendConnection(targetMember, note.trim());
      setTargetMember(null);
      setNote('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1 p-1 sm:p-1.5 bg-white rounded-2xl shadow-rupal-sm overflow-x-auto no-scrollbar max-w-full">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setRoleFilter(tab.value)}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === tab.value
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                  : 'text-zinc-600 hover:text-[#0B0B0B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs font-medium text-zinc-500 tabular-nums whitespace-nowrap">
          {visibleMembers.length} {visibleMembers.length === 1 ? 'member' : 'members'}
        </p>
      </div>

      {visibleMembers.length === 0 ? (
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm py-14 text-center px-4 sm:px-6">
          <p className="font-display font-bold text-[#0B0B0B] mb-1">No members match that filter</p>
          <p className="text-sm text-zinc-500">Try clearing the search query or switching roles.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3 sm:gap-5">
          {visibleMembers.map((member) => {
            const connState = getConnectionStateForMember(connections, currentUserId, member.userId);
            return (
              <div
                key={member.userId}
                className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm hover:shadow-rupal-md transition-all p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(member.userId)}
                    className="w-full text-left flex items-center gap-3.5 mb-4 cursor-pointer group"
                  >
                    <Avatar
                      name={member.displayName}
                      src={member.avatarUrl}
                      role={member.role}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-base text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                        {member.displayName}
                      </h3>
                      <p className="text-xs text-zinc-500 truncate">
                        <span className={member.role === 'investor' ? 'text-[#B3001B] font-semibold' : 'font-medium text-zinc-700'}>
                          {ROLE_LABELS[member.role]}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>@{member.handle}</span>
                        {member.location && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{member.location}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </button>

                  <p className="text-sm font-semibold text-[#0B0B0B] mb-1.5">{member.headline}</p>
                  {member.bio && (
                    <p className="text-xs text-zinc-600 leading-relaxed mb-4 line-clamp-3">{member.bio}</p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#F5F5F7] text-xs">
                    <div>
                      <span className="block text-zinc-500 mb-0.5">Seeking</span>
                      <span className="text-[#0B0B0B] font-medium">{member.seeking || 'Connections & ideas'}</span>
                    </div>
                    <div>
                      <span className="block text-zinc-500 mb-0.5">Offering</span>
                      <span className="text-[#0B0B0B] font-medium">{member.offering || 'Honest feedback'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(member.userId)}
                      className="text-xs font-semibold text-zinc-600 hover:text-[#0B0B0B] transition-colors cursor-pointer"
                    >
                      View Profile
                    </button>
                    {onMessageMember && (
                      <button
                        type="button"
                        onClick={() => onMessageMember(member)}
                        aria-label={`Message ${member.displayName}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Message</span>
                      </button>
                    )}
                  </div>

                  {connState.status === 'none' && (
                    <button
                      type="button"
                      onClick={() => setTargetMember(member)}
                      aria-label={`Connect with ${member.displayName}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-sm hover:bg-[#B3001B] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Connect
                    </button>
                  )}
                  {connState.status === 'outgoing_pending' && (
                    <span className="px-3.5 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-medium text-zinc-500 whitespace-nowrap">
                      Pending
                    </span>
                  )}
                  {connState.status === 'accepted' && (
                    <span className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Connected
                    </span>
                  )}
                  {connState.status === 'declined' && (
                    <span className="text-xs text-zinc-400 whitespace-nowrap">Closed</span>
                  )}
                  {connState.status === 'incoming_pending' && connState.record && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondConnection(connState.record!.connectionId, 'accepted')}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondConnection(connState.record!.connectionId, 'declined')}
                        className="px-3 py-1.5 text-xs font-medium bg-[#F5F5F7] rounded-xl text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Intro Note Modal */}
      {targetMember && (
        <div
          className="fixed inset-0 z-50 bg-[#0B0B0B]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-modal-title"
        >
          <div className="bg-white w-full max-w-md rounded-2xl sm:rounded-3xl shadow-rupal-lg p-4 sm:p-7 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 id="connect-modal-title" className="font-display font-bold text-lg text-[#0B0B0B]">
                Connect with {targetMember.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setTargetMember(null)}
                aria-label="Close connection dialog"
                className="p-2 rounded-full bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmConnect} className="space-y-4">
              <div>
                <label htmlFor="intro-note" className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">
                  Short warm intro note (Optional)
                </label>
                <textarea
                  id="intro-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder={`Hi ${targetMember.displayName.split(' ')[0]}, I'd love to compare notes on ${targetMember.focus || 'what you are building'}.`}
                  className="w-full px-4 py-3 text-sm rounded-2xl bg-[#F5F5F7] text-[#0B0B0B] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none resize-none transition-all"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTargetMember(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] cursor-pointer disabled:opacity-50"
                >
                  {sending ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
