import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Paperclip,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  formatFileSize,
  readDocumentAttachment,
  SAFE_DOC_ACCEPT,
  triggerSafeDownload,
} from '../utils/mediaUtils';
import { fetchChatAttachment } from '../services/firestoreService';
import {
  formatRelativeTime,
  getUnreadCountForConversation,
  ROLE_LABELS,
  validateChatMessagePayload,
} from '../utils/platformLogic';
import type {
  ChatConversation,
  ChatMessage,
  FileAttachmentPayload,
  MemberProfile,
} from '../types/platform';

interface MessagesViewProps {
  currentUser: MemberProfile;
  members: MemberProfile[];
  conversations: ChatConversation[];
  activeConversationId: string | null;
  messages: ChatMessage[];
  isSignedIn: boolean;
  onSelectConversation: (conversationId: string | null) => void;
  onStartConversation: (member: MemberProfile) => Promise<void>;
  onSendMessage: (
    conversation: ChatConversation,
    body: string,
    mediaUrl: string,
    attachment?: FileAttachmentPayload | null,
  ) => Promise<void>;
  onOpenProfile: (userId: string) => void;
  onOpenAuth: () => void;
}

const ICEBREAKERS = [
  'Interested in collaborating!',
  'Open to sharing your pitch deck or demo?',
  'Would love to swap feedback this week.',
];

function getOtherParticipant(convo: ChatConversation, myId: string) {
  const isA = convo.participantAId === myId;
  return {
    userId: isA ? convo.participantBId : convo.participantAId,
    displayName: isA ? convo.participantBName : convo.participantAName,
    role: isA ? convo.participantBRole : convo.participantARole,
    avatarUrl: isA ? convo.participantBAvatarUrl : convo.participantAAvatarUrl,
  };
}

function formatDayHeading(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === y.getFullYear() &&
    d.getMonth() === y.getMonth() &&
    d.getDate() === y.getDate()
  ) {
    return 'Yesterday';
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function MessagesView({
  currentUser,
  members,
  conversations,
  activeConversationId,
  messages,
  isSignedIn,
  onSelectConversation,
  onStartConversation,
  onSendMessage,
  onOpenProfile,
  onOpenAuth,
}: MessagesViewProps) {
  const [threadSearch, setThreadSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [showImageUrl, setShowImageUrl] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [attachment, setAttachment] = useState<FileAttachmentPayload | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversationId === activeConversationId) || null,
    [conversations, activeConversationId],
  );

  const filteredConversations = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
    if (!q) return sorted;
    return sorted.filter((c) => {
      const other = getOtherParticipant(c, currentUser.userId);
      return `${other.displayName} ${other.role} ${c.lastMessageText}`.toLowerCase().includes(q);
    });
  }, [conversations, threadSearch, currentUser.userId]);

  const pickerMembers = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return members
      .filter((m) => m.userId !== currentUser.userId)
      .filter((m) =>
        q
          ? `${m.displayName} ${m.handle} ${m.role} ${m.focus}`.toLowerCase().includes(q)
          : true,
      );
  }, [members, pickerQuery, currentUser.userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeConversationId]);

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const loaded = await readDocumentAttachment(file, { isSignedIn });
      setAttachment(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadMsgFile = async (msg: ChatMessage) => {
    if (msg.localAttachmentUrl) {
      triggerSafeDownload(msg.localAttachmentUrl, msg.attachmentName || 'file');
      return;
    }
    if (!msg.attachmentId || downloadingId) return;
    setDownloadingId(msg.attachmentId);
    try {
      const fetched = await fetchChatAttachment(msg.attachmentId);
      if (fetched?.dataUrl) {
        triggerSafeDownload(fetched.dataUrl, fetched.fileName || msg.attachmentName || 'file');
      } else {
        setError('Could not download this file right now.');
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeConversation || sending) return;
    const validation = validateChatMessagePayload(draft, imageUrl, Boolean(attachment));
    if (!validation.ok) {
      setError(validation.error || 'Enter a message.');
      return;
    }
    setError('');
    setSending(true);
    try {
      await onSendMessage(activeConversation, draft.trim(), imageUrl.trim(), attachment);
      setDraft('');
      setImageUrl('');
      setAttachment(null);
      setShowImageUrl(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const otherActive = activeConversation
    ? getOtherParticipant(activeConversation, currentUser.userId)
    : null;

  return (
    <div className="space-y-3">
      {!isSignedIn && (
        <div className="bg-[#0B0B0B] text-white px-3.5 py-2.5 rounded-2xl shadow-rupal-dark flex items-center justify-between gap-2.5">
          <p className="text-[11px] sm:text-xs text-zinc-200 leading-snug">
            Local chat preview. Sign in for live messaging.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3 py-1.5 rounded-xl bg-[#B3001B] text-white text-[11px] font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      <div
        className={`bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md overflow-hidden grid md:grid-cols-12 min-h-[340px] ${
          isSignedIn
            ? 'h-[calc(100dvh-9.25rem-env(safe-area-inset-bottom))] md:h-[calc(100dvh-9.5rem)] lg:h-[calc(100dvh-10.5rem)]'
            : 'h-[calc(100dvh-12.5rem-env(safe-area-inset-bottom))] md:h-[calc(100dvh-13rem)] lg:h-[calc(100dvh-12.5rem)]'
        }`}
      >
        {/* Left Pane: Conversation List */}
        <aside
          className={`md:col-span-5 lg:col-span-4 flex flex-col bg-[#F5F5F7]/65 min-h-0 ${
            activeConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 sm:p-4 space-y-3 bg-white shadow-rupal-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#0B0B0B]">Messages</h2>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Chat</span>
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search chats..."
                aria-label="Search conversations"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[#F5F5F7] text-[#0B0B0B] placeholder:text-zinc-400 outline-none focus:bg-white focus:shadow-rupal-xs transition-all"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <MessageCircle className="w-8 h-8 text-zinc-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0B0B0B]">No conversations yet</p>
                <p className="text-xs text-zinc-500">
                  Start a direct chat with any founder, investor, or builder on Core Joint.
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer"
                >
                  Start a Chat
                </button>
              </div>
            ) : (
              filteredConversations.map((convo) => {
                const other = getOtherParticipant(convo, currentUser.userId);
                const unread = getUnreadCountForConversation(convo, currentUser.userId);
                const isSelected = convo.conversationId === activeConversationId;
                return (
                  <button
                    key={convo.conversationId}
                    type="button"
                    onClick={() => onSelectConversation(convo.conversationId)}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                        : 'bg-white text-[#0B0B0B] shadow-rupal-xs hover:shadow-rupal-sm'
                    }`}
                  >
                    <Avatar
                      name={other.displayName}
                      src={other.avatarUrl}
                      role={other.role}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm truncate">
                          {other.displayName}
                        </span>
                        <span
                          className={`text-[10px] whitespace-nowrap tabular-nums ${
                            isSelected ? 'text-zinc-300' : 'text-zinc-400'
                          }`}
                        >
                          {formatRelativeTime(convo.lastMessageAtMs)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-xs truncate ${
                            isSelected
                              ? 'text-zinc-300'
                              : unread > 0
                                ? 'text-[#0B0B0B] font-semibold'
                                : 'text-zinc-500'
                          }`}
                        >
                          {convo.lastMessageText || `${ROLE_LABELS[other.role]} · Tap to say hi`}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#B3001B] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat Thread */}
        <section
          className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 bg-white ${
            activeConversation ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConversation || !otherActive ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
              <div className="w-14 h-14 rounded-3xl bg-[#F5F5F7] flex items-center justify-center">
                <MessageCircle className="w-7 h-7 text-[#B3001B]" aria-hidden="true" />
              </div>
              <h3 className="font-display font-bold text-lg text-[#0B0B0B]">
                Direct Messaging
              </h3>
              <p className="text-sm text-zinc-500 max-w-sm">
                Connect privately with founders, investors, entrepreneurs, and tech beginners to explore collaborations and deals.
              </p>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-sm hover:bg-[#B3001B] transition-colors cursor-pointer"
              >
                Choose a Member
              </button>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-3.5 sm:px-5 py-3 bg-white shadow-rupal-xs flex items-center justify-between gap-3 shrink-0 z-10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    aria-label="Back to messages list"
                    className="md:hidden p-2 rounded-full bg-[#F5F5F7] text-[#0B0B0B] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProfile(otherActive.userId)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                  >
                    <Avatar
                      name={otherActive.displayName}
                      src={otherActive.avatarUrl}
                      role={otherActive.role}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                        {otherActive.displayName}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {ROLE_LABELS[otherActive.role]}
                      </p>
                    </div>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProfile(otherActive.userId)}
                  className="px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Profile
                </button>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3 bg-[#F5F5F7]/45">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-8">
                    <p className="text-sm font-semibold text-[#0B0B0B]">
                      Say hello to {otherActive.displayName.split(' ')[0]}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 max-w-md">
                      {ICEBREAKERS.map((line) => (
                        <button
                          key={line}
                          type="button"
                          onClick={() => setDraft(line)}
                          className="px-3 py-2 rounded-xl bg-white text-xs font-medium text-zinc-700 shadow-rupal-xs hover:text-[#B3001B] transition-colors cursor-pointer"
                        >
                          {line}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = msg.senderId === currentUser.userId;
                    const dayLabel = formatDayHeading(msg.createdAtMs);
                    const prevDayLabel =
                      idx > 0 ? formatDayHeading(messages[idx - 1].createdAtMs) : '';
                    const showDivider = dayLabel !== prevDayLabel;
                    return (
                      <div key={msg.messageId} className="space-y-2">
                        {showDivider && (
                          <div className="flex justify-center py-1">
                            <span className="px-3 py-0.5 rounded-full bg-white text-[10px] font-semibold text-zinc-500 shadow-rupal-xs">
                              {dayLabel}
                            </span>
                          </div>
                        )}
                        <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 space-y-2 ${
                              isMine
                                ? 'bg-[#0B0B0B] text-white rounded-br-md shadow-rupal-sm'
                                : 'bg-white text-[#0B0B0B] rounded-bl-md shadow-rupal-xs'
                            }`}
                          >
                            {msg.mediaUrl && (
                              <img
                                src={msg.mediaUrl}
                                alt="Shared attachment"
                                className="rounded-xl max-h-56 w-full object-cover"
                              />
                            )}
                            {msg.attachmentName && (msg.attachmentId || msg.localAttachmentUrl) && (
                              <button
                                type="button"
                                onClick={() => handleDownloadMsgFile(msg)}
                                disabled={downloadingId === msg.attachmentId}
                                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                  isMine
                                    ? 'bg-white/10 hover:bg-white/20 text-white'
                                    : 'bg-[#F5F5F7] hover:bg-zinc-200 text-[#0B0B0B]'
                                }`}
                              >
                                <FileText className="w-4 h-4 shrink-0 text-[#B3001B]" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate">{msg.attachmentName}</p>
                                  <p className="text-[10px] opacity-70">
                                    {formatFileSize(msg.attachmentSizeBytes || 0)}
                                  </p>
                                </div>
                                <Download className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
                              </button>
                            )}
                            {msg.body && (
                              <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                                {msg.body}
                              </p>
                            )}
                            <p
                              className={`text-[10px] tabular-nums text-right ${
                                isMine ? 'text-zinc-400' : 'text-zinc-400'
                              }`}
                            >
                              {new Date(msg.createdAtMs).toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="p-2.5 sm:p-4 bg-white shadow-rupal-sm space-y-2 shrink-0"
              >
                {showImageUrl && (
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="Paste an https:// image URL..."
                      aria-label="Image URL to send"
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        setShowImageUrl(false);
                      }}
                      className="p-1.5 rounded-lg bg-[#F5F5F7] text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {attachment && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F5F5F7]">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#B3001B] shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold text-[#0B0B0B] truncate">
                        {attachment.fileName}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0">
                        {formatFileSize(attachment.sizeBytes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      aria-label="Remove attached file"
                      className="p-1 rounded-lg text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-[11px] font-medium text-[#B3001B] px-1">
                    {error}
                  </p>
                )}

                <div className="flex items-end gap-1.5 sm:gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={SAFE_DOC_ACCEPT}
                    onChange={handlePickFile}
                    className="hidden"
                    id="chat-file-upload"
                  />
                  <label
                    htmlFor="chat-file-upload"
                    aria-label="Attach document or file"
                    title="Send PDF, DOC, PPTX, XLSX, TXT, CSV, or image"
                    className={`p-2 sm:p-2.5 rounded-xl transition-colors shrink-0 cursor-pointer ${
                      attachment
                        ? 'bg-[#FDF2F4] text-[#B3001B]'
                        : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
                    }`}
                  >
                    <Paperclip className="w-4 h-4" aria-hidden="true" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowImageUrl((prev) => !prev)}
                    aria-label="Attach image URL"
                    className={`p-2 sm:p-2.5 rounded-xl transition-colors shrink-0 cursor-pointer ${
                      showImageUrl
                        ? 'bg-[#FDF2F4] text-[#B3001B]'
                        : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Message ${otherActive.displayName.split(' ')[0]}...`}
                    aria-label="Write a message"
                    className="flex-1 min-w-0 max-h-28 px-3.5 py-2.5 text-sm rounded-2xl bg-[#F5F5F7] text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:shadow-rupal-xs outline-none resize-none transition-all"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !imageUrl.trim() && !attachment)}
                    aria-label="Send message"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all shrink-0 cursor-pointer disabled:opacity-45"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* New Conversation Member Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0B0B0B]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start a new chat"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl sm:rounded-3xl shadow-rupal-lg p-4 sm:p-5 space-y-4 max-h-[85dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#0B0B0B]">Start a New Chat</h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close member picker"
                className="p-2 rounded-full bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search founders, investors, beginners..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
              />
            </div>
            <div className="overflow-y-auto space-y-2 pr-0.5 flex-1 min-h-0">
              {pickerMembers.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">No matching members found.</p>
              ) : (
                pickerMembers.map((member) => (
                  <button
                    key={member.userId}
                    type="button"
                    onClick={async () => {
                      setPickerOpen(false);
                      setPickerQuery('');
                      await onStartConversation(member);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#F5F5F7] hover:bg-[#0B0B0B] hover:text-white transition-all text-left cursor-pointer group"
                  >
                    <Avatar
                      name={member.displayName}
                      src={member.avatarUrl}
                      role={member.role}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-sm truncate">{member.displayName}</p>
                      <p className="text-xs text-zinc-500 group-hover:text-zinc-300 truncate">
                        {ROLE_LABELS[member.role]} · {member.headline || `@${member.handle}`}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
