import {
  Check,
  CheckCheck,
  Clock,
  ImagePlus,
  Mic,
  Phone,
  PhoneOff,
  Plus,
  Reply,
  Send,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, readFileAsDataUrl, timeAgo, uploadDataUrl } from '../lib/api';
import type { ConversationItem, MessageItem, PublicUser, SelfUser } from '../types';
import { Avatar, VerifiedBadge } from './Avatar';

interface MessagesViewProps {
  me: SelfUser;
  initialConversationId?: string | null;
  wsSocket: WebSocket | null;
  lastWsEvent: { event: string; payload: Record<string, unknown> } | null;
  onOpenUser: (userId: string) => void;
  onToast: (msg: string) => void;
  onRefreshUnread: () => void;
}

const QUICK_EMOJIS = ['❤️', '👍', '🔥', '😂', '🙏'];

export function MessagesView({
  me,
  initialConversationId,
  wsSocket,
  lastWsEvent,
  onOpenUser,
  onToast,
  onRefreshUnread,
}: MessagesViewProps) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [allUsers, setAllUsers] = useState<PublicUser[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [recording, setRecording] = useState(false);
  const [callState, setCallState] = useState<{ mode: 'audio' | 'video'; peer: PublicUser } | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const activeConv = conversations.find((c) => c.id === activeId) || null;
  const activePeer =
    activeConv && !activeConv.isGroup
      ? activeConv.participants.find((p) => p.id !== me.id) || null
      : null;

  async function loadConversations() {
    try {
      const res = await api<{ conversations: ConversationItem[] }>('/api/conversations');
      setConversations(res.conversations);
      if (!activeId && res.conversations[0]) {
        setActiveId(res.conversations[0].id);
      }
    } catch {
      onToast('Could not load conversations');
    }
  }

  async function loadMessages(convId: string) {
    try {
      const res = await api<{ messages: MessageItem[] }>(`/api/conversations/${convId}/messages`);
      setMessages(res.messages);
      onRefreshUnread();
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
      );
      window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch {
      onToast('Could not load messages');
    }
  }

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (initialConversationId) setActiveId(initialConversationId);
  }, [initialConversationId]);

  useEffect(() => {
    if (activeId) {
      loadMessages(activeId);
      setTypingUser(null);
      setReplyTo(null);
    }
  }, [activeId]);

  // Handle real-time WebSocket chat events
  useEffect(() => {
    if (!lastWsEvent) return;
    const { event, payload } = lastWsEvent;

    if (event === 'chat:message') {
      const msg = payload as unknown as MessageItem;
      if (msg.conversationId === activeId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      }
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === msg.conversationId
              ? {
                  ...c,
                  lastMessage: msg,
                  updatedAt: msg.createdAt,
                  unreadCount: msg.conversationId === activeId || msg.senderId === me.id ? 0 : c.unreadCount + 1,
                }
              : c,
          )
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      );
    }

    if (event === 'chat:typing' && payload.conversationId === activeId) {
      if (payload.isTyping) {
        setTypingUser(String(payload.displayName || 'Someone'));
      } else {
        setTypingUser(null);
      }
    }

    if (event === 'chat:seen' && payload.conversationId === activeId) {
      const uid = String(payload.userId);
      setMessages((prev) =>
        prev.map((m) =>
          m.seenBy.includes(uid) ? m : { ...m, seenBy: [...m.seenBy, uid] },
        ),
      );
    }

    if (event === 'chat:reaction' && payload.conversationId === activeId) {
      const msgId = String(payload.messageId);
      const reactions = payload.reactions as MessageItem['reactions'];
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions } : m)));
    }

    if (event === 'chat:deleted' && payload.conversationId === activeId) {
      const msgId = String(payload.messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, deletedForAll: true, text: 'Message deleted', mediaUrl: undefined }
            : m,
        ),
      );
    }
  }, [lastWsEvent, activeId, me.id]);

  function sendTyping(isTyping: boolean) {
    if (!wsSocket || wsSocket.readyState !== WebSocket.OPEN || !activeId) return;
    wsSocket.send(JSON.stringify({ event: 'chat:typing', payload: { conversationId: activeId, isTyping } }));
  }

  function handleTextChange(val: string) {
    setText(val);
    sendTyping(true);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => sendTyping(false), 1200);
  }

  async function sendMessage(e?: FormEvent, extra?: { mediaUrl: string; mediaType: 'image' | 'video' | 'audio' }) {
    if (e) e.preventDefault();
    if (!activeId) return;
    if (!extra && !text.trim()) return;
    try {
      sendTyping(false);
      await api(`/api/conversations/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          text: extra ? '' : text,
          mediaUrl: extra?.mediaUrl,
          mediaType: extra?.mediaType,
          replyToId: replyTo?.id,
        }),
      });
      setText('');
      setReplyTo(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send message');
    }
  }

  async function handleMediaUpload(file?: File) {
    if (!file || !activeId) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const up = await uploadDataUrl(dataUrl);
      await sendMessage(undefined, { mediaUrl: up.url, mediaType: up.mediaType });
    } catch {
      onToast('Could not upload media');
    }
  }

  async function toggleVoiceRecord() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const up = await uploadDataUrl(String(reader.result));
            await sendMessage(undefined, { mediaUrl: up.url, mediaType: 'audio' });
          } catch {
            onToast('Voice message upload failed');
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      onToast('Microphone permission is required for voice messages.');
    }
  }

  async function reactMessage(msgId: string, emoji: string) {
    try {
      await api(`/api/messages/${msgId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
    } catch {
      onToast('Could not react');
    }
  }

  async function deleteMessage(msgId: string) {
    try {
      await api(`/api/messages/${msgId}`, { method: 'DELETE' });
    } catch {
      onToast('Could not delete message');
    }
  }

  async function cycleDisappearing() {
    if (!activeConv) return;
    const options = [0, 30, 300, 86400];
    const nextIdx = (options.indexOf(activeConv.disappearingSec || 0) + 1) % options.length;
    const seconds = options[nextIdx];
    try {
      await api(`/api/conversations/${activeConv.id}/disappearing`, {
        method: 'PATCH',
        body: JSON.stringify({ seconds }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, disappearingSec: seconds } : c)),
      );
      onToast(seconds === 0 ? 'Disappearing messages off' : `Messages disappear after ${seconds >= 3600 ? '24h' : seconds >= 60 ? '5m' : '30s'}`);
    } catch {
      onToast('Could not update timer');
    }
  }

  async function openNewChatModal() {
    setShowNewModal(true);
    setSelectedMembers([]);
    setGroupName('');
    try {
      const res = await api<{ users: PublicUser[] }>('/api/users');
      setAllUsers(res.users.filter((u) => u.id !== me.id));
    } catch {
      onToast('Could not load contacts');
    }
  }

  async function createConversation() {
    if (selectedMembers.length === 0) return;
    try {
      const isGroup = selectedMembers.length > 1 || Boolean(groupName.trim());
      const res = await api<{ conversation: ConversationItem }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          participantIds: selectedMembers,
          isGroup,
          name: isGroup ? groupName || 'New Group' : undefined,
        }),
      });
      setShowNewModal(false);
      await loadConversations();
      setActiveId(res.conversation.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not start chat');
    }
  }

  function startCall(mode: 'audio' | 'video') {
    if (!activePeer) return;
    setCallState({ mode, peer: activePeer });
    if (wsSocket && wsSocket.readyState === WebSocket.OPEN) {
      wsSocket.send(
        JSON.stringify({
          event: 'call:signal',
          payload: { targetUserId: activePeer.id, kind: 'invite', mode },
        }),
      );
    }
  }

  const disLabel =
    !activeConv || !activeConv.disappearingSec
      ? 'Off'
      : activeConv.disappearingSec >= 3600
        ? '24h'
        : activeConv.disappearingSec >= 60
          ? '5m'
          : '30s';

  return (
    <div className="grid md:grid-cols-[290px_1fr] gap-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] overflow-hidden h-[calc(100vh-148px)] min-h-[520px]">
      {/* Conversation List */}
      <div className="border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display font-semibold text-base">Messages</h2>
          <button
            type="button"
            onClick={openNewChatModal}
            className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
            aria-label="New chat or group"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500 p-6 text-center">No chats yet. Start one with +</p>
          ) : (
            conversations.map((conv) => {
              const peer = !conv.isGroup ? conv.participants.find((p) => p.id !== me.id) : null;
              const title = conv.isGroup ? conv.name || 'Group Chat' : peer?.displayName || 'Chat';
              const active = conv.id === activeId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {conv.isGroup ? (
                    <div className="w-11 h-11 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                  ) : (
                    <Avatar user={peer || undefined} size="md" showOnline />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{title}</span>
                      {conv.lastMessage && (
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {timeAgo(conv.lastMessage.createdAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {conv.lastMessage?.text || (conv.lastMessage?.mediaUrl ? 'Sent media' : 'No messages yet')}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Chat Panel */}
      <div className="flex flex-col min-h-0">
        {activeConv ? (
          <>
            {/* Chat Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {activeConv.isGroup ? (
                  <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                ) : (
                  <Avatar
                    user={activePeer || undefined}
                    size="sm"
                    showOnline
                    onClick={() => activePeer && onOpenUser(activePeer.id)}
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-sm font-semibold truncate">
                    <span>{activeConv.isGroup ? activeConv.name : activePeer?.displayName}</span>
                    {activePeer?.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {typingUser
                      ? `${typingUser} is typing...`
                      : activeConv.isGroup
                        ? `${activeConv.participants.length} members`
                        : activePeer?.online
                          ? 'Online'
                          : 'Offline'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cycleDisappearing}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  title="Toggle disappearing messages timer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{disLabel}</span>
                </button>
                {activePeer && (
                  <>
                    <button
                      type="button"
                      onClick={() => startCall('audio')}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                      aria-label="Audio call"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall('video')}
                      className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                      aria-label="Video call"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70 dark:bg-[#090B10]/40">
              {messages.map((m) => {
                const mine = m.senderId === me.id;
                const seenByOther = m.seenBy.some((id) => id !== me.id);
                const deliveredToOther = m.deliveredTo.some((id) => id !== me.id);
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} group`}>
                    <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm space-y-1.5 ${
                      mine
                        ? 'bg-blue-600 text-white rounded-br-md'
                        : 'bg-white dark:bg-[#171C28] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-md'
                    }`}>
                      {activeConv.isGroup && !mine && (
                        <div className="text-[11px] font-semibold text-blue-500">
                          {m.sender?.displayName}
                        </div>
                      )}
                      {m.replyToPreview && (
                        <div className={`text-[11px] px-2.5 py-1 rounded-lg ${mine ? 'bg-blue-700/70 text-blue-100' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                          {m.replyToPreview}
                        </div>
                      )}
                      {m.mediaUrl && m.mediaType === 'image' && (
                        <img
                          src={m.mediaUrl}
                          alt="Chat media"
                          className="rounded-xl max-h-60 object-cover"
                        />
                      )}
                      {m.mediaUrl && m.mediaType === 'video' && (
                        <video src={m.mediaUrl} controls className="rounded-xl max-h-60" />
                      )}
                      {m.mediaUrl && m.mediaType === 'audio' && (
                        <audio src={m.mediaUrl} controls className="max-w-[220px] h-9" />
                      )}
                      {m.text && (
                        <p className={m.deletedForAll ? 'italic opacity-70' : ''}>{m.text}</p>
                      )}
                      <div className={`flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-blue-100' : 'text-slate-400'}`}>
                        <span>{timeAgo(m.createdAt)}</span>
                        {mine && !m.deletedForAll && (
                          seenByOther ? (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                          ) : deliveredToOther ? (
                            <CheckCheck className="w-3.5 h-3.5 opacity-60" />
                          ) : (
                            <Check className="w-3.5 h-3.5 opacity-60" />
                          )
                        )}
                      </div>
                    </div>

                    {/* Reactions & Hover Actions */}
                    <div className="flex items-center gap-1 mt-1 px-1">
                      {m.reactions.length > 0 && (
                        <div className="flex items-center gap-1 text-xs bg-white dark:bg-[#171C28] border border-slate-200 dark:border-slate-800 rounded-full px-2 py-0.5">
                          {m.reactions.map((r, i) => (
                            <span key={i}>{r.emoji}</span>
                          ))}
                        </div>
                      )}
                      {!m.deletedForAll && (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                          {QUICK_EMOJIS.slice(0, 3).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => reactMessage(m.id, em)}
                              className="w-6 h-6 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-xs cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            className="w-6 h-6 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 cursor-pointer"
                            aria-label="Reply"
                          >
                            <Reply className="w-3 h-3" />
                          </button>
                          {mine && (
                            <button
                              type="button"
                              onClick={() => deleteMessage(m.id)}
                              className="w-6 h-6 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-rose-500 cursor-pointer"
                              aria-label="Delete message"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Reply Preview Bar */}
            {replyTo && (
              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D111A] flex items-center justify-between text-xs">
                <span className="truncate text-slate-600 dark:text-slate-300">
                  Replying to: <strong>{replyTo.text || '[Media]'}</strong>
                </span>
                <button type="button" onClick={() => setReplyTo(null)} className="cursor-pointer">
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            )}

            {/* Composer */}
            <form onSubmit={sendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => handleMediaUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Send photo or video"
              >
                <ImagePlus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={toggleVoiceRecord}
                className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${
                  recording
                    ? 'bg-rose-600 text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500'
                }`}
                aria-label={recording ? 'Stop voice recording' : 'Record voice message'}
              >
                {recording ? <Square className="w-4 h-4 fill-white" /> : <Mic className="w-5 h-5" />}
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder={recording ? 'Recording voice message...' : 'Message...'}
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Select a conversation or start a new chat.
          </div>
        )}
      </div>

      {/* New Chat / Group Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base">New Conversation</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            {selectedMembers.length > 1 && (
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name (optional)"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-sm"
              />
            )}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {allUsers.map((u) => {
                const picked = selectedMembers.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setSelectedMembers((prev) =>
                        picked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                      )
                    }
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border cursor-pointer ${
                      picked ? 'border-blue-500 bg-blue-500/10' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar user={u} size="sm" showOnline />
                      <div className="text-left">
                        <div className="text-sm font-semibold">{u.displayName}</div>
                        <div className="text-xs text-slate-500">@{u.username}</div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-blue-500">
                      {picked ? 'Added' : 'Add'}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={selectedMembers.length === 0}
              onClick={createConversation}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {selectedMembers.length > 1 ? 'Create Group Chat' : 'Start Chat'}
            </button>
          </div>
        </div>
      )}

      {/* Call Modal */}
      {callState && (
        <div className="fixed inset-0 z-50 bg-[#090B10]/95 flex flex-col items-center justify-center p-6 text-white space-y-6">
          <Avatar user={callState.peer} size="2xl" ring="unseen" />
          <div className="text-center space-y-1">
            <h3 className="font-display text-2xl font-bold">{callState.peer.displayName}</h3>
            <p className="text-sm text-slate-400">
              {callState.mode === 'video' ? 'Video call' : 'Audio call'} signaling via WebSocket
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCallState(null)}
            className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 flex items-center justify-center cursor-pointer"
            aria-label="End call"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
}
