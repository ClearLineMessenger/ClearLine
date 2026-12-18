import React, { useEffect, useMemo, useState } from 'react';
import { Languages, Send, Trash2 } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, isFirestoreUnavailableError } from '../lib/firebase';
import {
  createGlobalFeedComment,
  deleteGlobalFeedComment,
} from '../lib/chatService';
import { useTranslation } from '../lib/i18n';
import { translateSingleText } from '../lib/translator';
import { resolveCompactAuthorPhotoRef } from '../lib/profileVisuals';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  GlobalFeedComment,
  GlobalFeedPost,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface FeedPostCommentsDrawerProps {
  post: GlobalFeedPost;
  profile: UserPrivateProfile;
  isAdmin: boolean;
  locale: string;
  peerDirectories: Record<string, UserDirectoryEntry>;
  blockedUidSet?: Set<string>;
  onOpenProfile: (uid: string) => void;
}

export const FeedPostCommentsDrawer: React.FC<FeedPostCommentsDrawerProps> = ({
  post,
  profile,
  isAdmin,
  locale,
  peerDirectories,
  blockedUidSet,
  onOpenProfile,
}) => {
  const { t } = useTranslation(locale);
  const [comments, setComments] = useState<GlobalFeedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [sending, setSending] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [translatedComments, setTranslatedComments] = useState<
    Record<string, { text: string; detectedLang: string; showOriginal?: boolean }>
  >({});
  const [translatingCommentIds, setTranslatingCommentIds] = useState<Record<string, boolean>>({});

  const handleTranslateComment = async (comment: GlobalFeedComment) => {
    const existing = translatedComments[comment.id];
    if (existing) {
      setTranslatedComments((prev) => ({
        ...prev,
        [comment.id]: { ...existing, showOriginal: !existing.showOriginal },
      }));
      return;
    }
    setTranslatingCommentIds((prev) => ({ ...prev, [comment.id]: true }));
    try {
      const res = await translateSingleText({ text: comment.text, targetLocale: locale });
      setTranslatedComments((prev) => ({
        ...prev,
        [comment.id]: {
          text: res.translatedText,
          detectedLang: res.detectedSourceLang,
          showOriginal: false,
        },
      }));
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to translate reply.');
    } finally {
      setTranslatingCommentIds((prev) => {
        const next = { ...prev };
        delete next[comment.id];
        return next;
      });
    }
  };

  useEffect(() => {
    setLoading(true);
    setCommentError(null);

    const primaryCommentsMap = new Map<string, GlobalFeedComment>();
    const ownCommentsMap = new Map<string, GlobalFeedComment>();

    const syncMergedComments = () => {
      const merged = new Map<string, GlobalFeedComment>();
      primaryCommentsMap.forEach((c, id) => merged.set(id, c));
      ownCommentsMap.forEach((c, id) => merged.set(id, c));
      const sorted = Array.from(merged.values()).sort(
        (a, b) =>
          (a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) -
          (b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER)
      );
      setComments(sorted);
      setLoading(false);
    };

    const primaryQuery =
      post.audienceType === 'public'
        ? query(
            collection(db, 'globalFeedPosts', post.id, 'comments'),
            where('postAudienceType', '==', 'public'),
            limit(100)
          )
        : post.authorId === profile.uid
        ? query(
            collection(db, 'globalFeedPosts', post.id, 'comments'),
            where('postAuthorId', '==', profile.uid),
            limit(100)
          )
        : Array.isArray(post.allowedUids) && post.allowedUids.includes(profile.uid)
        ? query(
            collection(db, 'globalFeedPosts', post.id, 'comments'),
            where('postAllowedUids', 'array-contains', profile.uid),
            limit(100)
          )
        : query(
            collection(db, 'globalFeedPosts', post.id, 'comments'),
            where('authorId', '==', profile.uid),
            limit(100)
          );

    const unsubPrimary = onSnapshot(
      primaryQuery,
      (snap) => {
        primaryCommentsMap.clear();
        snap.docs.forEach((d) => {
          primaryCommentsMap.set(d.id, {
            id: d.id,
            ...(d.data() as Omit<GlobalFeedComment, 'id'>),
          });
        });
        syncMergedComments();
      },
      (err) => {
        if (!isFirestoreUnavailableError(err)) {
          setCommentError(err instanceof Error ? err.message : 'Unable to load replies.');
        }
        setLoading(false);
      }
    );

    const ownQuery = query(
      collection(db, 'globalFeedPosts', post.id, 'comments'),
      where('authorId', '==', profile.uid),
      limit(100)
    );
    const unsubOwn = onSnapshot(
      ownQuery,
      (snap) => {
        ownCommentsMap.clear();
        snap.docs.forEach((d) => {
          ownCommentsMap.set(d.id, {
            id: d.id,
            ...(d.data() as Omit<GlobalFeedComment, 'id'>),
          });
        });
        syncMergedComments();
      },
      () => {
        // Fallback silently if primaryQuery already handles visibility
      }
    );

    return () => {
      unsubPrimary();
      unsubOwn();
    };
  }, [post.id, post.audienceType, post.authorId, post.allowedUids, profile.uid]);

  const visibleComments = useMemo(
    () => comments.filter((c) => !blockedUidSet?.has(c.authorId)),
    [comments, blockedUidSet]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || sending) return;
    setSending(true);
    setCommentError(null);
    try {
      await createGlobalFeedComment(post, {
        authorId: profile.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhotoURL: resolveCompactAuthorPhotoRef(profile),
        text: commentText.trim(),
      });
      setCommentText('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSending(false);
    }
  };

  const formatCommentTime = (ms?: number | null) => {
    if (!ms) return 'Just now';
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleTimeString();
    }
  };

  return (
    <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
      {loading ? (
        <p className="text-[11px] text-slate-500">Loading comments...</p>
      ) : visibleComments.length === 0 ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          No comments yet. Start the conversation.
        </p>
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {visibleComments.map((comment) => {
            const canDelete =
              comment.authorId === profile.uid || post.authorId === profile.uid || isAdmin;
            const peer = peerDirectories[comment.authorId];
            const avatarDataUrl =
              comment.authorId === profile.uid
                ? profile.avatarDataUrl
                : peer?.avatarDataUrl || comment.authorPhotoURL;
            const photoURL =
              comment.authorId === profile.uid
                ? profile.photoURL
                : peer?.photoURL || comment.authorPhotoURL;
            const photoFrameId =
              comment.authorId === profile.uid
                ? profile.photoFrameId
                : peer?.photoFrameId;
            const photoFrameExpiresAtMs =
              comment.authorId === profile.uid
                ? profile.photoFrameExpiresAtMs
                : peer?.photoFrameExpiresAtMs;

            return (
              <div
                key={comment.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-white dark:bg-[#131922] border border-slate-200/80 dark:border-slate-800 px-3 py-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(comment.authorId)}
                    className="shrink-0 mt-0.5 cursor-pointer"
                  >
                    <ProfileAvatar
                      avatarDataUrl={avatarDataUrl}
                      photoURL={photoURL}
                      displayName={comment.authorName}
                      photoFrameId={photoFrameId}
                      photoFrameExpiresAtMs={photoFrameExpiresAtMs}
                      showFrameEmblem={false}
                      className="h-6 w-6 rounded-full"
                      textClassName="text-[10px] font-bold"
                      iconClassName="h-3.5 w-3.5"
                      emojiClassName="text-xs leading-none"
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(comment.authorId)}
                        className="font-semibold text-slate-900 dark:text-white hover:text-emerald-500 cursor-pointer"
                      >
                        {comment.authorName}
                      </button>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {formatCommentTime(comment.createdAt?.toMillis?.())}
                      </span>
                    </div>
                    <p
                      dir="auto"
                      className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words mt-0.5"
                    >
                      {translatedComments[comment.id] && !translatedComments[comment.id].showOriginal
                        ? translatedComments[comment.id].text
                        : comment.text}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                      <button
                        type="button"
                        disabled={Boolean(translatingCommentIds[comment.id])}
                        onClick={() => void handleTranslateComment(comment)}
                        className="inline-flex items-center gap-1 hover:text-emerald-500 cursor-pointer"
                      >
                        <Languages className="h-3 w-3" />
                        <span>
                          {translatingCommentIds[comment.id]
                            ? t('translating')
                            : translatedComments[comment.id] &&
                              !translatedComments[comment.id].showOriginal
                            ? `${t('translatedFrom')} ${translatedComments[comment.id].detectedLang} · ${t('showOriginal')}`
                            : t('translate')}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void deleteGlobalFeedComment(post.id, comment.id)}
                    aria-label="Delete comment"
                    className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {post.allowComments !== false ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
          <input
            type="text"
            dir="auto"
            maxLength={1000}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a reply to this post..."
            className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
          />
          <button
            type="submit"
            disabled={sending || !commentText.trim()}
            className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? '...' : 'Reply'}</span>
          </button>
        </form>
      ) : (
        <p className="text-[11px] text-slate-500 italic">Comments are turned off for this post.</p>
      )}
      {commentError && (
        <p className="text-[11px] text-rose-600 dark:text-rose-400">{commentError}</p>
      )}
    </div>
  );
};
