import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Heart,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Palette,
  Pencil,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  Type,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  compressImageToDataUrl,
  compressVideoToDataUrl,
  formatShortTime,
  formatStatusExpiryRemaining,
  isStatusActive,
  STATUS_BG_COLORS,
} from '../lib/seedData';
import {
  DEFAULT_CHANNEL_EXTRAS,
  type MingleFeatureState,
} from '../lib/features';
import {
  makeEntityModDocId,
  type EntityModerationDoc,
} from '../lib/adminFirestore';
import type {
  Channel,
  ChannelPost,
  StatusUpdate,
  StatusViewRecord,
  UserAccount,
} from '../types/whatsapp';

interface UpdatesTabProps {
  currentUser: UserAccount;
  statuses: StatusUpdate[];
  channels: Channel[];
  followedChannelIds: Set<string>;
  onCreateStatus: (payload: {
    type: 'text' | 'image' | 'video';
    text: string;
    bgColor: string;
    mediaUrl: string;
  }) => Promise<void>;
  onMarkStatusViewed: (status: StatusUpdate) => void;
  onToggleLikeStatus: (status: StatusUpdate) => Promise<void>;
  onReplyToStatus: (status: StatusUpdate, replyText: string) => Promise<void>;
  onFetchStatusViews: (statusId: string) => Promise<StatusViewRecord[]>;
  onDeleteStatus: (status: StatusUpdate) => void;
  onCreateChannel: (payload: {
    name: string;
    description: string;
    avatar: string;
  }) => Promise<Channel>;
  onToggleFollowChannel: (
    channel: Channel,
    currentlyFollowing: boolean
  ) => Promise<void>;
  onFetchChannelPosts: (channelId: string) => Promise<ChannelPost[]>;
  onCreateChannelPost: (
    channel: Channel,
    payload: { type: 'text' | 'image' | 'video'; text: string; mediaUrl: string }
  ) => Promise<ChannelPost>;
  onDeleteChannelPost: (channelId: string, postId: string) => Promise<void>;
  onReactChannelPost: (
    channelId: string,
    post: ChannelPost,
    delta: 1 | -1
  ) => Promise<void>;
  openComposerTrigger?: boolean;
  onCloseComposerTrigger?: () => void;
  features?: MingleFeatureState;
  onUpdateFeatures?: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  entityModMap?: Record<string, EntityModerationDoc>;
}

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  currentUser,
  statuses,
  channels,
  followedChannelIds,
  onCreateStatus,
  onMarkStatusViewed,
  onToggleLikeStatus,
  onReplyToStatus,
  onFetchStatusViews,
  onDeleteStatus,
  onCreateChannel,
  onToggleFollowChannel,
  onFetchChannelPosts,
  onCreateChannelPost,
  onDeleteChannelPost,
  onReactChannelPost,
  openComposerTrigger,
  onCloseComposerTrigger,
  features,
  onUpdateFeatures,
  entityModMap = {},
}) => {
  const [composerMode, setComposerMode] = useState<'none' | 'text'>(
    openComposerTrigger ? 'text' : 'none'
  );
  const [statusText, setStatusText] = useState('');
  const [bgIndex, setBgIndex] = useState(0);
  const [statusFontIdx, setStatusFontIdx] = useState(0);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [statusUploadBusy, setStatusUploadBusy] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [videoMuted, setVideoMuted] = useState(false);
  const [statusReplyText, setStatusReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [replySentToast, setReplySentToast] = useState(false);
  const [likingStatusId, setLikingStatusId] = useState<string | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement | null>(null);

  // Status views drawer (owner only)
  const [showViewsDrawer, setShowViewsDrawer] = useState(false);
  const [viewsLoading, setViewsLoading] = useState(false);
  const [statusViews, setStatusViews] = useState<StatusViewRecord[]>([]);

  // Channels state
  const [channelSearch, setChannelSearch] = useState('');
  const [copiedChannelId, setCopiedChannelId] = useState<string | null>(null);
  const [mutedChannelIds, setMutedChannelIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('mw_muted_channels');
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');
  const [newChannelAvatar, setNewChannelAvatar] = useState('');
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [channelError, setChannelError] = useState('');

  // Active opened Channel detail view + Profile Info Modal
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [channelPosts, setChannelPosts] = useState<ChannelPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postText, setPostText] = useState('');
  const [postSubmitting, setPostSubmitting] = useState(false);
  const [channelInfoTarget, setChannelInfoTarget] = useState<Channel | null>(null);
  const [showChannelTools, setShowChannelTools] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [storyDraft, setStoryDraft] = useState('');
  const [giveawayDraft, setGiveawayDraft] = useState('');

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const channelPostImageRef = useRef<HTMLInputElement | null>(null);
  const channelPostVideoRef = useRef<HTMLInputElement | null>(null);

  const myStatuses = useMemo(
    () =>
      statuses
        .filter(
          (s) =>
            isStatusActive(s) &&
            s.ownerId === currentUser.uid &&
            s.authorDisplayId === currentUser.uid
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [statuses, currentUser.uid]
  );

  const otherStatuses = useMemo(
    () =>
      statuses
        .filter(
          (s) =>
            isStatusActive(s) &&
            !(
              s.ownerId === currentUser.uid &&
              s.authorDisplayId === currentUser.uid
            )
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [statuses, currentUser.uid]
  );

  const allViewable = useMemo(
    () => [...myStatuses, ...otherStatuses],
    [myStatuses, otherStatuses]
  );

  useEffect(() => {
    if (viewerIndex !== null && (viewerIndex < 0 || viewerIndex >= allViewable.length)) {
      setViewerIndex(null);
      setShowViewsDrawer(false);
    }
  }, [viewerIndex, allViewable.length]);

  const allChannels = useMemo(
    () => [...channels].sort((a, b) => b.lastPostAtMs - a.lastPostAtMs),
    [channels]
  );

  const activeChannel = useMemo(
    () => allChannels.find((c) => c.channelId === activeChannelId) || null,
    [allChannels, activeChannelId]
  );

  useEffect(() => {
    if (!activeChannelId) return;
    let cancelled = false;
    setPostsLoading(true);
    onFetchChannelPosts(activeChannelId)
      .then((posts) => {
        if (!cancelled) setChannelPosts(posts);
      })
      .finally(() => {
        if (!cancelled) setPostsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeChannelId, onFetchChannelPosts]);

  const openViewer = (status: StatusUpdate) => {
    const idx = allViewable.findIndex((s) => s.statusId === status.statusId);
    if (idx >= 0) {
      setShowViewsDrawer(false);
      setStatusViews([]);
      setViewerIndex(idx);
      if (!status.viewerIds.includes(currentUser.uid)) {
        onMarkStatusViewed(status);
      }
    }
  };

  const handleOpenViewsDrawer = async (status: StatusUpdate) => {
    if (status.ownerId !== currentUser.uid) return;
    setShowViewsDrawer(true);
    setViewsLoading(true);
    try {
      const records = await onFetchStatusViews(status.statusId);
      setStatusViews(records);
    } finally {
      setViewsLoading(false);
    }
  };

  const handlePublishText = async () => {
    if (!statusText.trim()) return;
    const textVal = statusText.trim();
    setStatusError('');
    setStatusText('');
    setComposerMode('none');
    onCloseComposerTrigger?.();
    try {
      await onCreateStatus({
        type: 'text',
        text: textVal,
        bgColor: STATUS_BG_COLORS[bgIndex],
        mediaUrl: '',
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not publish status.');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError('');
    setStatusUploadBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      await onCreateStatus({
        type: 'image',
        text: file.name.replace(/\.[^.]+$/, ''),
        bgColor: '#0E1621',
        mediaUrl: dataUrl,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Invalid photo file.');
    } finally {
      setStatusUploadBusy(false);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError('');
    setStatusUploadBusy(true);
    try {
      const dataUrl = await compressVideoToDataUrl(file);
      await onCreateStatus({
        type: 'video',
        text: file.name.replace(/\.[^.]+$/, ''),
        bgColor: '#000000',
        mediaUrl: dataUrl,
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('play()') || lower.includes('user gesture') || lower.includes('notallowed')) {
        setStatusError(
          'Browser blocked automatic video processing. Please pick a shorter video clip (under 550 KB) or try again.'
        );
      } else {
        setStatusError(
          rawMsg || 'Could not upload video. Please use a short clip under 500 KB.'
        );
      }
    } finally {
      setStatusUploadBusy(false);
    }
  };

  const handleChannelAvatarSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setChannelError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setNewChannelAvatar(dataUrl);
    } catch (err) {
      setChannelError(
        err instanceof Error ? err.message : 'Unable to process channel photo.'
      );
    }
  };

  const handleCreateChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim() || creatingChannel) return;
    setChannelError('');
    setCreatingChannel(true);
    try {
      const created = await onCreateChannel({
        name: newChannelName.trim().slice(0, 80),
        description: newChannelDesc.trim().slice(0, 300),
        avatar: newChannelAvatar,
      });
      setNewChannelName('');
      setNewChannelDesc('');
      setNewChannelAvatar('');
      setShowCreateChannel(false);
      setActiveChannelId(created.channelId);
    } catch (err) {
      setChannelError(
        err instanceof Error ? err.message : 'Failed to create channel.'
      );
    } finally {
      setCreatingChannel(false);
    }
  };

  const getChannelMod = (channelId: string) =>
    entityModMap[makeEntityModDocId('channel', channelId)];

  const isFollowingChannel = (channel: Channel) =>
    followedChannelIds.has(channel.channelId);

  const handleFollowToggle = async (channel: Channel) => {
    setChannelError('');
    if (getChannelMod(channel.channelId)?.suspended && !followedChannelIds.has(channel.channelId)) {
      setChannelError('This channel has been suspended by an administrator.');
      return;
    }
    try {
      await onToggleFollowChannel(channel, followedChannelIds.has(channel.channelId));
    } catch (err) {
      setChannelError(
        err instanceof Error ? err.message : 'Could not update channel follow status.'
      );
    }
  };

  const handlePublishChannelText = async () => {
    if (!activeChannel || !postText.trim() || postSubmitting) return;
    if (getChannelMod(activeChannel.channelId)?.suspended) {
      setChannelError('This channel has been suspended by an administrator.');
      return;
    }
    setPostSubmitting(true);
    setChannelError('');
    try {
      const created = await onCreateChannelPost(activeChannel, {
        type: 'text',
        text: postText.trim(),
        mediaUrl: '',
      });
      setChannelPosts((prev) => [...prev, created]);
      setPostText('');
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Could not send post.');
    } finally {
      setPostSubmitting(false);
    }
  };

  const handleChannelMediaPost = async (
    mediaType: 'image' | 'video',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeChannel || postSubmitting) return;
    if (getChannelMod(activeChannel.channelId)?.suspended) {
      setChannelError('This channel has been suspended by an administrator.');
      return;
    }
    setPostSubmitting(true);
    setChannelError('');
    try {
      const mediaUrl =
        mediaType === 'image'
          ? await compressImageToDataUrl(file, 720, 0.72)
          : await compressVideoToDataUrl(file);
      const created = await onCreateChannelPost(activeChannel, {
        type: mediaType,
        text: postText.trim() || file.name.replace(/\.[^.]+$/, ''),
        mediaUrl,
      });
      setChannelPosts((prev) => [...prev, created]);
      setPostText('');
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      setChannelError(
        rawMsg.toLowerCase().includes('user gesture') || rawMsg.toLowerCase().includes('play()')
          ? 'Browser blocked automatic video processing. Please pick a shorter clip (under 550 KB).'
          : rawMsg || 'Could not attach media.'
      );
    } finally {
      setPostSubmitting(false);
    }
  };

  const activeViewing = viewerIndex !== null ? allViewable[viewerIndex] : null;
  const isStatusOwner = Boolean(
    activeViewing && activeViewing.ownerId === currentUser.uid
  );
  const canViewStatusReaders = Boolean(
    activeViewing &&
      activeViewing.ownerId === currentUser.uid &&
      activeViewing.authorDisplayId === currentUser.uid
  );

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#17212B] relative">
      {/* Header */}
      <header className="min-h-[56px] pt-safe px-4 flex items-center justify-between bg-white dark:bg-[#17212B] text-[#0F1419] dark:text-white border-b border-black/[0.06] dark:border-white/[0.06] shrink-0">
        <h1 className="text-xl font-bold tracking-tight">Updates</h1>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Photo status"
            aria-label="Add photo status"
          >
            <Camera className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Video status"
            aria-label="Add video status"
          >
            <Video className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setComposerMode('text')}
            className="min-w-[42px] min-h-[42px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Text status"
            aria-label="Add text status"
          >
            <Pencil className="w-5 h-5" />
          </button>
        </div>
      </header>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        onChange={handleVideoUpload}
        className="hidden"
      />

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto pb-24 md:pb-6">
        {(statusUploadBusy || statusError) && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs flex items-center justify-between gap-2">
            {statusUploadBusy ? (
              <span className="flex items-center gap-2 text-[#1668C7] dark:text-[#1682FB] font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                Uploading status...
              </span>
            ) : (
              <span className="text-red-500">{statusError}</span>
            )}
            {statusError && (
              <button
                type="button"
                onClick={() => setStatusError('')}
                className="p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
              Status
            </h2>
            <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
              Visible to your contacts only · 24 hours
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#EFF3F8] dark:bg-[#17212B] text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1 cursor-pointer"
            >
              <Video className="w-3 h-3" />
              <span>Video</span>
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#EFF3F8] dark:bg-[#17212B] text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3 h-3" />
              <span>Photo</span>
            </button>
          </div>
        </div>

        {/* My Status Row */}
        <div className="px-4 py-2.5 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B]">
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
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2AABEE] text-white border-2 border-white dark:border-[#0B1220] flex items-center justify-center">
                  <Plus className="w-3 h-3" />
                </span>
              )}
            </div>
            <div>
              <div className="text-[15px] font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                My status
              </div>
              <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                {myStatuses.length > 0
                  ? `${myStatuses.length} update${myStatuses.length > 1 ? 's' : ''} · ${formatShortTime(myStatuses[0].createdAtMs)} · ${formatStatusExpiryRemaining(myStatuses[0].createdAtMs)}`
                  : 'Tap to add text, photo, or video status (24h)'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setComposerMode('text')}
            className="px-3 py-1.5 rounded-full text-xs font-medium bg-[#EFF3F8] dark:bg-[#17212B] text-[#1668C7] dark:text-[#1682FB] hover:bg-[#E4E7EA] dark:hover:bg-[#233245] cursor-pointer"
          >
            Add
          </button>
        </div>

        {/* Other / Assistant Updates */}
        {otherStatuses.length > 0 && (
          <div className="mt-2">
            <div className="px-4 py-2 text-xs font-semibold text-[#657A94] dark:text-[#7C92AD]">
              Recent updates
            </div>
            {otherStatuses.map((st) => {
              const seen = st.viewerIds.includes(currentUser.uid);
              return (
                <button
                  key={st.statusId}
                  type="button"
                  onClick={() => openViewer(st)}
                  className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] text-left cursor-pointer"
                >
                  <Avatar
                    src={st.authorAvatar}
                    name={st.authorName}
                    size="md"
                    statusRing={seen ? 'seen' : 'unseen'}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                      {st.authorName}
                    </div>
                    <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                      {st.type === 'video' ? 'Video · ' : ''}
                      {formatShortTime(st.createdAtMs)} · {formatStatusExpiryRemaining(st.createdAtMs)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Channels Section */}
        <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/10">
          <div className="px-4 py-2 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Channels
              </h2>
              <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                Tap any channel to read posts or tap its photo for followers
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setChannelError('');
                setShowCreateChannel(true);
              }}
              className="px-3 py-1.5 rounded-full bg-[#3390EC] hover:brightness-110 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create channel</span>
            </button>
          </div>

          {allChannels.length > 0 && (
            <div className="px-4 pb-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B]">
                <Search className="w-4 h-4 text-[#657A94] dark:text-[#7C92AD] shrink-0" />
                <input
                  type="text"
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  placeholder="Search channels..."
                  className="flex-1 bg-transparent text-xs text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#657A94] dark:placeholder:text-[#7C92AD] focus:outline-none"
                />
                {channelSearch && (
                  <button
                    type="button"
                    onClick={() => setChannelSearch('')}
                    className="text-[#657A94] hover:text-[#0B1220] cursor-pointer"
                    aria-label="Clear channel search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {allChannels.length === 0 ? (
            <div className="px-6 py-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#1682FB]/15 text-[#1682FB] flex items-center justify-center mx-auto">
                <Megaphone className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                No channels yet
              </p>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD] max-w-xs mx-auto">
                Create your own channel to broadcast updates, photos, and videos to followers.
              </p>
            </div>
          ) : (
            allChannels
              .filter((ch) => {
                if (!channelSearch.trim()) return true;
                const q = channelSearch.toLowerCase();
                return (
                  ch.name.toLowerCase().includes(q) ||
                  ch.description.toLowerCase().includes(q)
                );
              })
              .map((ch) => {
              const isFollowing = isFollowingChannel(ch);
              const chMod = getChannelMod(ch.channelId);
              const chSuspended = Boolean(chMod?.suspended);
              return (
                <div
                  key={ch.channelId}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveChannelId(ch.channelId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveChannelId(ch.channelId);
                    }
                  }}
                  className={`px-4 py-3 flex items-start gap-3.5 hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] cursor-pointer transition-colors ${
                    chSuspended ? 'opacity-70' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setChannelInfoTarget(ch);
                    }}
                    className="shrink-0 rounded-full hover:scale-105 transition-transform cursor-pointer"
                    aria-label={`View ${ch.name} followers and info`}
                  >
                    <Avatar src={ch.avatar} name={ch.name} size="md" isCommunity />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[15px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {ch.name}
                        </span>
                        {chMod?.verified && (
                          <BadgeCheck className="w-4 h-4 text-[#1682FB] shrink-0" aria-label="Verified Channel" />
                        )}
                        {chMod?.featured && !chSuspended && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9px] font-bold uppercase shrink-0">
                            Featured
                          </span>
                        )}
                        {chSuspended && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[9px] font-bold uppercase shrink-0">
                            Suspended
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={chSuspended && !isFollowing}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFollowToggle(ch);
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 cursor-pointer transition-colors disabled:opacity-45 ${
                          isFollowing
                            ? 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                            : 'bg-[#E3F1FF] dark:bg-[#1682FB]/20 text-[#1668C7] dark:text-[#1682FB]'
                        }`}
                      >
                        {chSuspended && !isFollowing ? (
                          'Suspended'
                        ) : isFollowing ? (
                          <span className="inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Following
                          </span>
                        ) : (
                          'Follow'
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-[#657A94] dark:text-[#7C92AD] mt-0.5 line-clamp-1">
                      {chSuspended
                        ? chMod?.reason || 'This channel has been suspended by an administrator.'
                        : ch.lastPostText || ch.description || 'Tap to view channel posts'}
                    </p>
                    <p className="text-[11px] text-[#1668C7] dark:text-[#1682FB] mt-0.5 tabular-nums">
                      {ch.followerCount.toLocaleString()} followers
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Create Channel Modal (Mobile Compatible) */}
      {showCreateChannel && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <form
            onSubmit={handleCreateChannelSubmit}
            className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-black/10 dark:border-white/10"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Create Channel
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateChannel(false)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {channelError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                {channelError}
              </div>
            )}

            <div className="flex justify-center">
              <label className="relative cursor-pointer">
                <Avatar
                  src={newChannelAvatar}
                  name={newChannelName || 'Channel'}
                  size="xl"
                  isCommunity
                />
                <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow">
                  <Camera className="w-4 h-4" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleChannelAvatarSelect}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Channel Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  placeholder="e.g. Tech News Daily"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={newChannelDesc}
                  onChange={(e) => setNewChannelDesc(e.target.value)}
                  placeholder="Describe your channel for followers..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB] resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!newChannelName.trim() || creatingChannel}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {creatingChannel && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creatingChannel ? 'Creating...' : 'Create Channel'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Channel Feed View Overlay (Mobile & Desktop friendly) */}
      {activeChannel && (
        <div
          style={{ height: 'var(--visual-viewport-height, 100dvh)' }}
          className="fixed inset-0 z-40 md:absolute md:inset-0 md:h-full bg-[#C8DFC6] dark:bg-[#0E1621] flex flex-col min-h-0"
        >
          <header className="min-h-[56px] pt-safe px-2 sm:px-4 flex items-center justify-between bg-white dark:bg-[#17212B] text-[#0F1419] dark:text-white border-b border-black/[0.06] dark:border-white/[0.06] shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setActiveChannelId(null)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Back to updates"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setChannelInfoTarget(activeChannel)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left py-1 pr-2 rounded-xl hover:bg-white/10 cursor-pointer"
              >
                <Avatar
                  src={activeChannel.avatar}
                  name={activeChannel.name}
                  size="sm"
                  isCommunity
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-semibold truncate">
                      {activeChannel.name}
                    </span>
                    {getChannelMod(activeChannel.channelId)?.verified && (
                      <BadgeCheck className="w-4 h-4 text-[#7CC4FF] shrink-0" />
                    )}
                    {getChannelMod(activeChannel.channelId)?.suspended && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-bold uppercase shrink-0">
                        Suspended
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white/80 tabular-nums truncate">
                    {activeChannel.followerCount.toLocaleString()} followers · Tap photo for info
                  </div>
                </div>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !mutedChannelIds[activeChannel.channelId];
                  setMutedChannelIds((prev) => {
                    const updated = { ...prev, [activeChannel.channelId]: next };
                    try {
                      window.localStorage.setItem(
                        'mw_muted_channels',
                        JSON.stringify(updated)
                      );
                    } catch {
                      // Ignore storage restrictions
                    }
                    return updated;
                  });
                }}
                className="min-w-[36px] min-h-[36px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
                title={mutedChannelIds[activeChannel.channelId] ? 'Unmute channel' : 'Mute channel'}
                aria-label="Toggle channel mute"
              >
                {mutedChannelIds[activeChannel.channelId] ? (
                  <BellOff className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}${window.location.pathname}?channel=${encodeURIComponent(activeChannel.channelId)}`;
                  navigator.clipboard?.writeText(link).catch(() => undefined);
                  setCopiedChannelId(activeChannel.channelId);
                  window.setTimeout(() => setCopiedChannelId(null), 1500);
                }}
                className="min-w-[36px] min-h-[36px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
                title="Copy channel link"
                aria-label="Copy channel link"
              >
                {copiedChannelId === activeChannel.channelId ? (
                  <Check className="w-4 h-4 text-[#E3F1FF]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleFollowToggle(activeChannel)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                  isFollowingChannel(activeChannel)
                    ? 'bg-white/15 text-white'
                    : 'bg-[#2AABEE] text-white'
                }`}
              >
                {isFollowingChannel(activeChannel) ? 'Following' : 'Follow'}
              </button>
            </div>
          </header>

          <input
            ref={channelPostImageRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleChannelMediaPost('image', e)}
            className="hidden"
          />
          <input
            ref={channelPostVideoRef}
            type="file"
            accept="video/*"
            onChange={(e) => handleChannelMediaPost('video', e)}
            className="hidden"
          />

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {channelError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                {channelError}
              </div>
            )}

            {/* Telegram-style Channel Stats & Tools Strip */}
            {features && onUpdateFeatures && (() => {
              const cx = features.channelExtrasById[activeChannel.channelId] || DEFAULT_CHANNEL_EXTRAS;
              const patchExtras = (partial: Partial<typeof cx>) => {
                onUpdateFeatures((prev) => ({
                  ...prev,
                  channelExtrasById: {
                    ...prev.channelExtrasById,
                    [activeChannel.channelId]: {
                      ...(prev.channelExtrasById[activeChannel.channelId] || DEFAULT_CHANNEL_EXTRAS),
                      ...partial,
                    },
                  },
                }));
              };
              const isChannelOwner = activeChannel.ownerId === currentUser.uid;
              return (
                <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-[#17212B] border border-black/5 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-[#4D627B] dark:text-[#9DB2CB]">
                      <span className="px-2 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] font-semibold">
                        {cx.isPrivate ? 'Private' : 'Public'}
                      </span>
                      <span className="tabular-nums">
                        <Eye className="w-3.5 h-3.5 inline mr-1" />
                        {cx.viewsCount + channelPosts.length * 4} views
                      </span>
                      <span className="tabular-nums">
                        {(activeChannel.followerCount || 0) + cx.subscriberCountBoost} subs
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowChannelTools((v) => !v)}
                      className="text-xs font-semibold text-[#1668C7] dark:text-[#2AABEE] cursor-pointer"
                    >
                      {showChannelTools ? 'Hide Tools' : 'Channel Tools'}
                    </button>
                  </div>

                  {cx.stories.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {cx.stories.map((st) => (
                        <div
                          key={st.id}
                          style={{ backgroundColor: st.color }}
                          className="min-w-[120px] max-w-[150px] p-2.5 rounded-xl text-white text-[11px] font-semibold shrink-0"
                        >
                          {st.text}
                        </div>
                      ))}
                    </div>
                  )}

                  {showChannelTools && (
                    <div className="space-y-3 pt-2 border-t border-black/5 dark:border-white/10 text-xs">
                      {isChannelOwner && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => patchExtras({ isPrivate: !cx.isPrivate })}
                            className="py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] font-semibold cursor-pointer"
                          >
                            {cx.isPrivate ? 'Make Public' : 'Make Private'}
                          </button>
                          <button
                            type="button"
                            onClick={() => patchExtras({ monetizationEnabled: !cx.monetizationEnabled })}
                            className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                              cx.monetizationEnabled
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-[#EFF3F8] dark:bg-[#233245]'
                            }`}
                          >
                            Monetize: {cx.monetizationEnabled ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => patchExtras({ subscriptionsEnabled: !cx.subscriptionsEnabled })}
                            className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                              cx.subscriptionsEnabled
                                ? 'bg-[#1682FB]/20 text-[#1668C7] dark:text-[#2AABEE]'
                                : 'bg-[#EFF3F8] dark:bg-[#233245]'
                            }`}
                          >
                            Subs: {cx.subscriptionsEnabled ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      )}

                      {cx.monetizationEnabled && (
                        <div className="p-2 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-200 flex items-center justify-between">
                          <span>Paid content preview ({cx.paidContentPrice})</span>
                          <span className="font-semibold">Eligible</span>
                        </div>
                      )}

                      {isChannelOwner && (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={storyDraft}
                            onChange={(e) => setStoryDraft(e.target.value)}
                            placeholder="Add channel story..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!storyDraft.trim()) return;
                              patchExtras({
                                stories: [
                                  {
                                    id: `cs_${Date.now()}`,
                                    text: storyDraft.trim(),
                                    color: STATUS_BG_COLORS[cx.stories.length % STATUS_BG_COLORS.length],
                                    createdAtMs: Date.now(),
                                  },
                                  ...cx.stories,
                                ].slice(0, 6),
                              });
                              setStoryDraft('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white font-semibold cursor-pointer"
                          >
                            + Story
                          </button>
                        </div>
                      )}

                      {/* Giveaway */}
                      <div className="space-y-1.5 p-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245]">
                        <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                          🎁 Giveaway {cx.giveawayTitle ? `· ${cx.giveawayTitle}` : ''}
                        </div>
                        {isChannelOwner && !cx.giveawayTitle && (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={giveawayDraft}
                              onChange={(e) => setGiveawayDraft(e.target.value)}
                              placeholder="Prize name..."
                              className="flex-1 px-2 py-1 rounded bg-white dark:bg-[#17212B] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!giveawayDraft.trim()) return;
                                patchExtras({ giveawayTitle: giveawayDraft.trim() });
                                setGiveawayDraft('');
                              }}
                              className="px-2.5 py-1 rounded bg-[#1682FB] text-white font-semibold cursor-pointer"
                            >
                              Start
                            </button>
                          </div>
                        )}
                        {cx.giveawayTitle && (
                          <div className="flex items-center justify-between gap-2">
                            <span>{cx.giveawayEntries.length} joined</span>
                            <button
                              type="button"
                              disabled={cx.giveawayEntries.includes(currentUser.displayName)}
                              onClick={() =>
                                patchExtras({
                                  giveawayEntries: [...cx.giveawayEntries, currentUser.displayName],
                                })
                              }
                              className="px-2.5 py-1 rounded bg-[#1682FB] disabled:opacity-50 text-white font-semibold cursor-pointer"
                            >
                              {cx.giveawayEntries.includes(currentUser.displayName) ? 'Joined ✓' : 'Join Giveaway'}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Discussion Comments */}
                      <div className="space-y-1.5">
                        <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                          Discussion ({cx.comments.length})
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {cx.comments.map((cm) => (
                            <div
                              key={cm.id}
                              className="px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#233245]"
                            >
                              <span className="font-semibold text-[#1668C7] dark:text-[#2AABEE]">
                                {cm.author}:{' '}
                              </span>
                              <span>{cm.text}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder="Add a comment..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!commentDraft.trim()) return;
                              patchExtras({
                                comments: [
                                  ...cx.comments,
                                  {
                                    id: `cm_${Date.now()}`,
                                    author: currentUser.displayName,
                                    text: commentDraft.trim(),
                                    createdAtMs: Date.now(),
                                  },
                                ].slice(-30),
                              });
                              setCommentDraft('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white font-semibold cursor-pointer"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {postsLoading ? (
              <div className="py-12 flex items-center justify-center text-xs text-[#657A94] dark:text-[#7C92AD] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#1682FB]" />
                <span>Loading channel posts...</span>
              </div>
            ) : channelPosts.length === 0 ? (
              <div className="py-16 text-center space-y-2 max-w-xs mx-auto">
                <Megaphone className="w-10 h-10 text-[#1682FB] mx-auto" />
                <p className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  No posts yet
                </p>
                <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  {activeChannel.ownerId === currentUser.uid
                    ? 'Write an announcement, photo, or video update below for your followers.'
                    : 'Only the channel admin can publish updates here.'}
                </p>
              </div>
            ) : (
              channelPosts.map((post) => {
                const liked = Boolean(likedPostIds[post.postId]);
                const isAdmin = activeChannel.ownerId === currentUser.uid;
                return (
                  <div
                    key={post.postId}
                    className="max-w-lg mx-auto bg-white dark:bg-[#17212B] rounded-2xl p-3.5 shadow-xs space-y-2 border border-black/5 dark:border-white/5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1668C7] dark:text-[#1682FB]">
                        {post.authorName}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                          {formatShortTime(post.createdAtMs)}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={async () => {
                              setChannelError('');
                              try {
                                await onDeleteChannelPost(activeChannel.channelId, post.postId);
                                setChannelPosts((prev) =>
                                  prev.filter((p) => p.postId !== post.postId)
                                );
                              } catch (err) {
                                setChannelError(
                                  err instanceof Error ? err.message : 'Could not delete post.'
                                );
                              }
                            }}
                            className="p-1 text-red-500 hover:bg-red-500/10 rounded-full cursor-pointer"
                            aria-label="Delete post"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {post.type === 'image' && post.mediaUrl && (
                      <img
                        src={post.mediaUrl}
                        alt={post.text || 'Channel post'}
                        className="w-full max-h-72 rounded-xl object-cover bg-black/5"
                      />
                    )}

                    {post.type === 'video' && post.mediaUrl && (
                      <video
                        src={post.mediaUrl}
                        controls
                        playsInline
                        className="w-full max-h-72 rounded-xl bg-black"
                      />
                    )}

                    {post.text && (
                      <p
                        dir="auto"
                        className="text-sm text-[#0B1220] dark:text-[#EEF4FC] whitespace-pre-wrap leading-snug"
                      >
                        {post.text}
                      </p>
                    )}

                    <div className="pt-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={async () => {
                          const delta: 1 | -1 = liked ? -1 : 1;
                          setLikedPostIds((prev) => ({
                            ...prev,
                            [post.postId]: !liked,
                          }));
                          setChannelPosts((prev) =>
                            prev.map((p) =>
                              p.postId === post.postId
                                ? { ...p, reactionCount: Math.max(0, p.reactionCount + delta) }
                                : p
                            )
                          );
                          try {
                            await onReactChannelPost(activeChannel.channelId, post, delta);
                          } catch {
                            setLikedPostIds((prev) => ({
                              ...prev,
                              [post.postId]: liked,
                            }));
                            setChannelPosts((prev) =>
                              prev.map((p) =>
                                p.postId === post.postId
                                  ? { ...p, reactionCount: post.reactionCount }
                                  : p
                              )
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          liked
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-[#EFF3F8] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.reactionCount}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {getChannelMod(activeChannel.channelId)?.suspended ? (
            <div className="px-4 py-3.5 bg-rose-500/15 border-t border-rose-500/30 text-center text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center justify-center gap-2">
              <Ban className="w-4 h-4 shrink-0" />
              <span>
                This channel has been suspended by an administrator.
                {getChannelMod(activeChannel.channelId)?.reason
                  ? ` Reason: ${getChannelMod(activeChannel.channelId)?.reason}`
                  : ''}
              </span>
            </div>
          ) : activeChannel.ownerId === currentUser.uid ? (
            <div className="px-3 py-2.5 bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={postSubmitting}
                onClick={() => channelPostImageRef.current?.click()}
                className="min-w-[40px] min-h-[40px] rounded-full bg-white dark:bg-[#233245] text-[#1682FB] flex items-center justify-center cursor-pointer shrink-0"
                title="Post photo"
              >
                <ImageIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={postSubmitting}
                onClick={() => channelPostVideoRef.current?.click()}
                className="min-w-[40px] min-h-[40px] rounded-full bg-white dark:bg-[#233245] text-[#1682FB] flex items-center justify-center cursor-pointer shrink-0"
                title="Post video"
              >
                <Video className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && postText.trim()) {
                    e.preventDefault();
                    handlePublishChannelText();
                  }
                }}
                placeholder="Write a channel update..."
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
              />
              <button
                type="button"
                disabled={!postText.trim() || postSubmitting}
                onClick={handlePublishChannelText}
                className="w-11 h-11 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Send channel post"
              >
                {postSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 ml-0.5" />
                )}
              </button>
            </div>
          ) : (
            <div className="px-4 py-3 bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 text-center text-xs text-[#657A94] dark:text-[#7C92AD]">
              Only the channel admin ({activeChannel.ownerName}) can send updates here.
            </div>
          )}
        </div>
      )}

      {/* Channel Profile Info Modal (Shows Followers Count & Info when tapping channel photo) */}
      {channelInfoTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl border border-black/10 dark:border-white/10">
            <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10">
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Channel Info
              </h2>
              <button
                type="button"
                onClick={() => setChannelInfoTarget(null)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 text-center space-y-3">
              <div className="flex justify-center">
                <Avatar
                  src={channelInfoTarget.avatar}
                  name={channelInfoTarget.name}
                  size="xl"
                  isCommunity
                />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                  {channelInfoTarget.name}
                </h3>
                <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] text-xs font-semibold tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  <span>{channelInfoTarget.followerCount.toLocaleString()} followers</span>
                </div>
              </div>

              {channelInfoTarget.description && (
                <p className="text-sm text-[#4D627B] dark:text-[#9DB2CB] px-2">
                  {channelInfoTarget.description}
                </p>
              )}

              <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                Admin: {channelInfoTarget.ownerName}
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => handleFollowToggle(channelInfoTarget)}
                  className={`flex-1 min-h-[44px] py-2.5 rounded-full text-sm font-semibold cursor-pointer ${
                    isFollowingChannel(channelInfoTarget)
                      ? 'bg-[#EFF3F8] dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC]'
                      : 'bg-[#3390EC] hover:brightness-110 text-white'
                  }`}
                >
                  {isFollowingChannel(channelInfoTarget) ? 'Following' : 'Follow Channel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = channelInfoTarget.channelId;
                    setChannelInfoTarget(null);
                    setActiveChannelId(id);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] text-sm font-semibold cursor-pointer"
                >
                  Open Posts
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Text Status Composer Overlay */}
      {(composerMode === 'text' || openComposerTrigger) && (
        <div
          style={{
            backgroundColor: STATUS_BG_COLORS[bgIndex],
            height: 'var(--visual-viewport-height, 100dvh)',
          }}
          className="fixed inset-0 z-50 flex flex-col justify-between p-6 text-white min-h-0 overflow-hidden"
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
                onClick={() => imageInputRef.current?.click()}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
                aria-label="Upload photo status"
              >
                <Camera className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
                aria-label="Upload video status"
              >
                <Video className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setStatusFontIdx((prev) => (prev + 1) % 4)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-black/20 flex items-center justify-center cursor-pointer"
                aria-label="Change font style"
                title="Change font style"
              >
                <Type className="w-5 h-5" />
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
              className={`w-full max-w-lg text-center text-2xl sm:text-3xl bg-transparent placeholder:text-white/50 focus:outline-none resize-none ${
                statusFontIdx === 1
                  ? 'font-serif italic font-medium'
                  : statusFontIdx === 2
                    ? 'font-mono font-semibold'
                    : statusFontIdx === 3
                      ? 'font-extrabold tracking-tight uppercase'
                      : 'font-semibold'
              }`}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handlePublishText}
              disabled={!statusText.trim()}
              className="w-14 h-14 rounded-full bg-[#2AABEE] disabled:opacity-40 text-white flex items-center justify-center shadow-lg cursor-pointer"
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
                  onClick={() => {
                    setViewerIndex(null);
                    setShowViewsDrawer(false);
                  }}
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
                    {formatShortTime(activeViewing.createdAtMs)} · {formatStatusExpiryRemaining(activeViewing.createdAtMs)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {activeViewing.type === 'video' && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !videoMuted;
                      setVideoMuted(next);
                      if (viewerVideoRef.current) {
                        viewerVideoRef.current.muted = next;
                        if (!next) {
                          viewerVideoRef.current.volume = 1;
                          viewerVideoRef.current.play().catch(() => undefined);
                        }
                      }
                    }}
                    className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                    aria-label={videoMuted ? 'Unmute status video' : 'Mute status video'}
                    title={videoMuted ? 'Unmute' : 'Mute'}
                  >
                    {videoMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onCreateStatus({
                        type: activeViewing.type,
                        text: activeViewing.text || `Reshared from ${activeViewing.authorName}`,
                        bgColor: activeViewing.bgColor || STATUS_BG_COLORS[0],
                        mediaUrl: activeViewing.mediaUrl || '',
                      });
                      setViewerIndex(null);
                    } catch {
                      // ignore
                    }
                  }}
                  className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  aria-label="Reshare status"
                  title="Reshare to my status"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                {/* Strictly ONLY status owner can delete */}
                {isStatusOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeViewing;
                      setViewerIndex(null);
                      setShowViewsDrawer(false);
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
          </div>

          <div className="flex-1 flex items-center justify-center relative px-6 overflow-hidden">
            {activeViewing.type === 'image' && activeViewing.mediaUrl ? (
              <img
                src={activeViewing.mediaUrl}
                alt={activeViewing.text || 'Status'}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain rounded-xl"
              />
            ) : activeViewing.type === 'video' && activeViewing.mediaUrl ? (
              <div className="relative flex flex-col items-center justify-center max-h-full max-w-full">
                <video
                  ref={(el) => {
                    viewerVideoRef.current = el;
                    if (el) {
                      el.muted = videoMuted;
                      el.volume = 1;
                    }
                  }}
                  key={activeViewing.statusId}
                  src={activeViewing.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  muted={videoMuted}
                  onCanPlay={(e) => {
                    const v = e.currentTarget;
                    v.volume = 1;
                    v.play().catch(() => {
                      // Browser blocked unmuted autoplay; fall back gracefully and offer tap to unmute
                      setVideoMuted(true);
                      v.muted = true;
                      v.play().catch(() => undefined);
                    });
                  }}
                  className="max-h-[65vh] max-w-full rounded-xl bg-black"
                />
                {videoMuted && (
                  <button
                    type="button"
                    onClick={() => {
                      setVideoMuted(false);
                      if (viewerVideoRef.current) {
                        viewerVideoRef.current.muted = false;
                        viewerVideoRef.current.volume = 1;
                        viewerVideoRef.current.play().catch(() => undefined);
                      }
                    }}
                    className="mt-2 px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 text-xs text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Tap for sound</span>
                  </button>
                )}
              </div>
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
                  setShowViewsDrawer(false);
                  setStatusReplyText('');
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
                  setShowViewsDrawer(false);
                  setStatusReplyText('');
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

          <div className="p-4 sm:p-5 bg-gradient-to-t from-black/80 via-black/55 to-transparent text-center space-y-2.5 z-10">
            {(activeViewing.type === 'image' || activeViewing.type === 'video') &&
              activeViewing.text && (
                <p className="text-sm text-white/95">{activeViewing.text}</p>
              )}

            {replySentToast && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1682FB] text-white text-xs font-semibold">
                <Check className="w-3.5 h-3.5" />
                <span>Reply sent to {activeViewing.authorName}</span>
              </div>
            )}

            {/* Strictly ONLY status owner can see view count, likes count & viewers */}
            {canViewStatusReaders ? (
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenViewsDrawer(activeViewing)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs text-white tabular-nums cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>
                    {activeViewing.viewerIds.length} view
                    {activeViewing.viewerIds.length === 1 ? '' : 's'}
                  </span>
                </button>
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 text-xs text-white tabular-nums">
                  <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
                  <span>{(activeViewing.likedBy || []).length}</span>
                </div>
              </div>
            ) : (
              /* WhatsApp-style Reply & Like bar for contacts' statuses */
              <div className="space-y-2.5 max-w-md mx-auto">
                <div className="flex items-center justify-center gap-2">
                  {(['❤️', '🔥', '👏', '😂', '😍', '👍'] as const).map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      disabled={replySending}
                      onClick={async () => {
                        setReplySending(true);
                        try {
                          await onReplyToStatus(activeViewing, emoji);
                          setReplySentToast(true);
                          window.setTimeout(() => setReplySentToast(false), 1800);
                        } finally {
                          setReplySending(false);
                        }
                      }}
                      className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 active:scale-90 text-lg flex items-center justify-center transition-transform cursor-pointer"
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const reply = statusReplyText.trim();
                    if (!reply || replySending) return;
                    setReplySending(true);
                    try {
                      await onReplyToStatus(activeViewing, reply);
                      setStatusReplyText('');
                      setReplySentToast(true);
                      window.setTimeout(() => setReplySentToast(false), 2200);
                    } finally {
                      setReplySending(false);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                <input
                  type="text"
                  maxLength={400}
                  value={statusReplyText}
                  onChange={(e) => setStatusReplyText(e.target.value)}
                  placeholder="Reply to status..."
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-full bg-white/15 backdrop-blur-md text-sm text-white placeholder:text-white/70 border border-white/20 focus:outline-none focus:ring-2 focus:ring-[#2AABEE]"
                />
                <button
                  type="button"
                  disabled={likingStatusId === activeViewing.statusId}
                  onClick={async () => {
                    setLikingStatusId(activeViewing.statusId);
                    try {
                      await onToggleLikeStatus(activeViewing);
                    } finally {
                      setLikingStatusId(null);
                    }
                  }}
                  aria-label="Like status"
                  className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer border ${
                    (activeViewing.likedBy || []).includes(currentUser.uid)
                      ? 'bg-rose-500 border-rose-400 text-white'
                      : 'bg-white/15 border-white/20 text-white hover:bg-white/25'
                  }`}
                >
                  <Heart
                    className={`w-5 h-5 ${
                      (activeViewing.likedBy || []).includes(currentUser.uid)
                        ? 'fill-current'
                        : ''
                    }`}
                  />
                </button>
                <button
                  type="submit"
                  disabled={!statusReplyText.trim() || replySending}
                  aria-label="Send status reply"
                  className="w-11 h-11 rounded-full bg-[#2AABEE] hover:bg-[#1DAA61] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {replySending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 ml-0.5" />
                  )}
                </button>
                </form>
              </div>
            )}
          </div>

          {/* Owner-Only Status Views Drawer */}
          {showViewsDrawer && canViewStatusReaders && (
            <div className="fixed inset-x-0 bottom-0 z-50 bg-white dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] rounded-t-3xl max-h-[55vh] flex flex-col shadow-2xl border-t border-black/10 dark:border-white/10">
              <div className="px-4 py-3 bg-[#1668C7] text-white rounded-t-3xl flex items-center justify-between">
                <div className="text-sm font-semibold tabular-nums">
                  Viewed by {statusViews.length || activeViewing.viewerIds.length}
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewsDrawer(false)}
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                  aria-label="Close viewers list"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {viewsLoading ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#657A94]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1682FB]" />
                    <span>Loading viewers...</span>
                  </div>
                ) : statusViews.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#657A94] dark:text-[#7C92AD]">
                    No views yet.
                  </div>
                ) : (
                  statusViews.map((vr) => (
                    <div
                      key={vr.viewerId}
                      className="flex items-center justify-between gap-3 px-2 py-2 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={vr.viewerAvatar} name={vr.viewerName} size="sm" />
                        <span className="text-sm font-medium truncate flex items-center gap-1.5">
                          <span>{vr.viewerName}</span>
                          {(activeViewing.likedBy || []).includes(vr.viewerId) && (
                            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" />
                          )}
                        </span>
                      </div>
                      <span className="text-xs text-[#657A94] dark:text-[#7C92AD] tabular-nums shrink-0">
                        {formatShortTime(vr.viewedAtMs)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
