import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Palette,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  compressImageToDataUrl,
  formatShortTime,
  STATUS_BG_COLORS,
} from '../lib/seedData';
import type { StatusUpdate, UserAccount } from '../types/whatsapp';

interface UpdatesTabProps {
  currentUser: UserAccount;
  statuses: StatusUpdate[];
  onCreateStatus: (payload: {
    type: 'text' | 'image';
    text: string;
    bgColor: string;
    mediaUrl: string;
  }) => Promise<void>;
  onMarkStatusViewed: (status: StatusUpdate) => void;
  onDeleteStatus: (status: StatusUpdate) => void;
  openComposerTrigger?: boolean;
  onCloseComposerTrigger?: () => void;
}

const CHANNELS = [
  {
    id: 'ch_mingle',
    name: 'MingleWaveChat Official',
    followers: 'MingleWaveChat Voice & AI Updates',
    snippet: 'Ask questions by voice, photo, or chat and hear spoken answers.',
  },
  {
    id: 'ch_daily',
    name: 'Daily Knowledge',
    followers: 'Science, Tech & Ideas',
    snippet: 'Tap MingleWaveChat Assistant anytime for quick summaries and explanations.',
  },
];

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  currentUser,
  statuses,
  onCreateStatus,
  onMarkStatusViewed,
  onDeleteStatus,
  openComposerTrigger,
  onCloseComposerTrigger,
}) => {
  const [composerMode, setComposerMode] = useState<'none' | 'text'>(
    openComposerTrigger ? 'text' : 'none'
  );
  const [statusText, setStatusText] = useState('');
  const [bgIndex, setBgIndex] = useState(0);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [followedChannels, setFollowedChannels] = useState<Record<string, boolean>>({
    ch_mingle: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const myStatuses = useMemo(
    () =>
      statuses
        .filter((s) => s.authorDisplayId === currentUser.uid)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [statuses, currentUser.uid]
  );

  const otherStatuses = useMemo(
    () =>
      statuses
        .filter((s) => s.authorDisplayId !== currentUser.uid)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [statuses, currentUser.uid]
  );

  const allViewable = useMemo(
    () => [...myStatuses, ...otherStatuses],
    [myStatuses, otherStatuses]
  );

  const openViewer = (status: StatusUpdate) => {
    const idx = allViewable.findIndex((s) => s.statusId === status.statusId);
    if (idx >= 0) {
      setViewerIndex(idx);
      if (!status.viewerIds.includes(currentUser.uid)) {
        onMarkStatusViewed(status);
      }
    }
  };

  const handlePublishText = async () => {
    if (!statusText.trim()) return;
    const textVal = statusText.trim();
    setStatusText('');
    setComposerMode('none');
    onCloseComposerTrigger?.();
    await onCreateStatus({
      type: 'text',
      text: textVal,
      bgColor: STATUS_BG_COLORS[bgIndex],
      mediaUrl: '',
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      await onCreateStatus({
        type: 'image',
        text: file.name.replace(/\.[^.]+$/, ''),
        bgColor: '#0B141A',
        mediaUrl: dataUrl,
      });
    } catch {
      // Ignore invalid photo
    }
  };

  const activeViewing = viewerIndex !== null ? allViewable[viewerIndex] : null;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21] relative">
      {/* Header */}
      <header className="h-14 px-4 flex items-center justify-between bg-[#008069] md:bg-white dark:bg-[#202C33] md:dark:bg-[#111B21] text-white md:text-[#111B21] md:dark:text-[#E9EDEF] border-b border-black/5 dark:border-white/10 shrink-0">
        <h1 className="text-xl font-bold tracking-tight">Updates</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Photo status"
            aria-label="Add photo status"
          >
            <Camera className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setComposerMode('text')}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Text status"
            aria-label="Add text status"
          >
            <Pencil className="w-5 h-5" />
          </button>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto pb-24 md:pb-6">
        <div className="px-4 pt-4 pb-2">
          <h2 className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            Status
          </h2>
        </div>

        {/* My Status Row */}
        <div className="px-4 py-2.5 flex items-center justify-between hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]">
          <button
            type="button"
            onClick={() => {
              if (myStatuses.length > 0) {
                openViewer(myStatuses[0]);
              } else {
                setComposerMode('text');
              }
            }}
            className="flex items-center gap-3.5 flex-1 text-left cursor-pointer"
          >
            <div className="relative">
              <Avatar
                src={currentUser.photoURL}
                name={currentUser.displayName}
                size="md"
                statusRing={myStatuses.length > 0 ? 'unseen' : 'none'}
              />
              {myStatuses.length === 0 && (
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#25D366] text-white border-2 border-white dark:border-[#111B21] flex items-center justify-center">
                  <Plus className="w-3 h-3" />
                </span>
              )}
            </div>
            <div>
              <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                My status
              </div>
              <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                {myStatuses.length > 0
                  ? `${myStatuses.length} update · ${formatShortTime(myStatuses[0].createdAtMs)}`
                  : 'Tap to add status update'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setComposerMode('text')}
            className="px-3 py-1.5 rounded-full text-xs font-medium bg-[#F0F2F5] dark:bg-[#202C33] text-[#008069] dark:text-[#00A884] hover:bg-[#E4E7EA] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            Add
          </button>
        </div>

        {/* Assistant Updates */}
        {otherStatuses.length > 0 && (
          <div className="mt-2">
            <div className="px-4 py-2 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
              Assistant updates
            </div>
            {otherStatuses.map((st) => {
              const seen = st.viewerIds.includes(currentUser.uid);
              return (
                <button
                  key={st.statusId}
                  type="button"
                  onClick={() => openViewer(st)}
                  className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] text-left cursor-pointer"
                >
                  <Avatar
                    src={st.authorAvatar}
                    name={st.authorName}
                    size="md"
                    statusRing={seen ? 'seen' : 'unseen'}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                      {st.authorName}
                    </div>
                    <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                      {formatShortTime(st.createdAtMs)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Highlights Section */}
        <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/10">
          <div className="px-4 py-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
              MingleWaveChat Channels
            </h2>
          </div>

          {CHANNELS.map((ch) => {
            const isFollowing = Boolean(followedChannels[ch.id]);
            return (
              <div
                key={ch.id}
                className="px-4 py-3 flex items-start gap-3.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]"
              >
                <Avatar name={ch.name} size="md" isCommunity />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                      {ch.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFollowedChannels((prev) => ({
                          ...prev,
                          [ch.id]: !prev[ch.id],
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                        isFollowing
                          ? 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
                          : 'bg-[#D9FDD3] dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]'
                      }`}
                    >
                      {isFollowing ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="w-3 h-3" /> Following
                        </span>
                      ) : (
                        'Follow'
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-0.5 line-clamp-1">
                    {ch.snippet}
                  </p>
                  <p className="text-[11px] text-[#8696A0] mt-0.5">{ch.followers}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Text Status Composer Overlay */}
      {(composerMode === 'text' || openComposerTrigger) && (
        <div
          style={{ backgroundColor: STATUS_BG_COLORS[bgIndex] }}
          className="fixed inset-0 z-50 flex flex-col justify-between p-6 text-white"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setComposerMode('none');
                onCloseComposerTrigger?.();
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
              aria-label="Close status composer"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
                aria-label="Upload photo status"
              >
                <Camera className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setBgIndex((prev) => (prev + 1) % STATUS_BG_COLORS.length)
                }
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
                aria-label="Change background color"
              >
                <Palette className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <textarea
              autoFocus
              rows={4}
              maxLength={400}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Type a MingleWaveChat status"
              className="w-full max-w-lg text-center text-2xl sm:text-3xl font-semibold bg-transparent placeholder:text-white/50 focus:outline-none resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handlePublishText}
              disabled={!statusText.trim()}
              className="w-14 h-14 rounded-full bg-[#25D366] disabled:opacity-40 text-white flex items-center justify-center shadow-lg cursor-pointer"
              aria-label="Publish status"
            >
              <Send className="w-6 h-6 ml-0.5" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Status Viewer */}
      {activeViewing && (
        <div
          style={{
            backgroundColor:
              activeViewing.type === 'text' ? activeViewing.bgColor : '#000000',
          }}
          className="fixed inset-0 z-50 flex flex-col justify-between text-white"
        >
          <div className="p-4 bg-gradient-to-b from-black/60 to-transparent space-y-3 z-10">
            <div className="flex gap-1">
              {allViewable.map((st, idx) => (
                <div
                  key={st.statusId}
                  className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className={`h-full bg-white ${
                      idx <= (viewerIndex ?? 0) ? 'w-full' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setViewerIndex(null)}
                  className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
                  aria-label="Close status"
                >
                  <X className="w-5 h-5" />
                </button>
                <Avatar
                  src={activeViewing.authorAvatar}
                  name={activeViewing.authorName}
                  size="sm"
                />
                <div>
                  <div className="text-sm font-semibold">
                    {activeViewing.authorDisplayId === currentUser.uid
                      ? 'My status'
                      : activeViewing.authorName}
                  </div>
                  <div className="text-xs text-white/75">
                    {formatShortTime(activeViewing.createdAtMs)}
                  </div>
                </div>
              </div>

              {activeViewing.ownerId === currentUser.uid && (
                <button
                  type="button"
                  onClick={() => {
                    const target = activeViewing;
                    setViewerIndex(null);
                    onDeleteStatus(target);
                  }}
                  className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  aria-label="Delete status"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center relative px-6 overflow-hidden">
            {activeViewing.type === 'image' && activeViewing.mediaUrl ? (
              <img
                src={activeViewing.mediaUrl}
                alt={activeViewing.text || 'Status'}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain rounded-xl"
              />
            ) : (
              <p className="text-2xl sm:text-3xl font-semibold text-center max-w-lg leading-snug">
                {activeViewing.text}
              </p>
            )}

            {viewerIndex !== null && viewerIndex > 0 && (
              <button
                type="button"
                onClick={() => {
                  const nextIdx = viewerIndex - 1;
                  setViewerIndex(nextIdx);
                  const st = allViewable[nextIdx];
                  if (st && !st.viewerIds.includes(currentUser.uid)) {
                    onMarkStatusViewed(st);
                  }
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/30 hover:bg-black/50 flex items-center justify-center cursor-pointer"
                aria-label="Previous status"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}
            {viewerIndex !== null && viewerIndex < allViewable.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  const nextIdx = viewerIndex + 1;
                  setViewerIndex(nextIdx);
                  const st = allViewable[nextIdx];
                  if (st && !st.viewerIds.includes(currentUser.uid)) {
                    onMarkStatusViewed(st);
                  }
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/30 hover:bg-black/50 flex items-center justify-center cursor-pointer"
                aria-label="Next status"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          <div className="p-5 bg-gradient-to-t from-black/70 to-transparent text-center space-y-2">
            {activeViewing.type === 'image' && activeViewing.text && (
              <p className="text-sm text-white/95">{activeViewing.text}</p>
            )}
            <div className="inline-flex items-center gap-1.5 text-xs text-white/75 tabular-nums">
              <Eye className="w-4 h-4" />
              <span>{activeViewing.viewerIds.length} views</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
