import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { GlobalFeedPost } from '../types/chat';

/**
 * Real-time merged subscription to all Global Feed posts the current user is
 * authorized to read under Firestore security rules:
 *  1) audienceType == 'public'
 *  2) authorId == viewerUid
 *  3) allowedUids array-contains viewerUid
 *
 * Sharing this hook in App.tsx gives GlobalFeedModal, ProfileViewerModal
 * (User Profile Feed), and Desktop Main Page instant live feed access
 * without duplicate Firestore listeners or composite index requirements.
 */
export function useGlobalFeedPosts(viewerUid: string | null | undefined, enabled = true): {
  posts: GlobalFeedPost[];
  loading: boolean;
} {
  const [publicPosts, setPublicPosts] = useState<GlobalFeedPost[]>([]);
  const [ownPosts, setOwnPosts] = useState<GlobalFeedPost[]>([]);
  const [targetedPosts, setTargetedPosts] = useState<GlobalFeedPost[]>([]);
  const [loadedBuckets, setLoadedBuckets] = useState(0);

  useEffect(() => {
    if (!viewerUid || !enabled) {
      setPublicPosts([]);
      setOwnPosts([]);
      setTargetedPosts([]);
      setLoadedBuckets(0);
      return;
    }

    let bucketsDone = 0;
    const seenBuckets = new Set<string>();
    const markLoaded = (bucket: string) => {
      if (!seenBuckets.has(bucket)) {
        seenBuckets.add(bucket);
        bucketsDone += 1;
        setLoadedBuckets(bucketsDone);
      }
    };

    const unsubPublic = onSnapshot(
      query(collection(db, 'globalFeedPosts'), where('audienceType', '==', 'public'), limit(60)),
      (snap) => {
        setPublicPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
        markLoaded('public');
      },
      () => markLoaded('public')
    );

    const unsubOwn = onSnapshot(
      query(collection(db, 'globalFeedPosts'), where('authorId', '==', viewerUid), limit(60)),
      (snap) => {
        setOwnPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
        markLoaded('own');
      },
      () => markLoaded('own')
    );

    const unsubTargeted = onSnapshot(
      query(
        collection(db, 'globalFeedPosts'),
        where('allowedUids', 'array-contains', viewerUid),
        limit(60)
      ),
      (snap) => {
        setTargetedPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
        markLoaded('targeted');
      },
      () => markLoaded('targeted')
    );

    return () => {
      unsubPublic();
      unsubOwn();
      unsubTargeted();
    };
  }, [viewerUid, enabled]);

  const posts = useMemo(() => {
    const map = new Map<string, GlobalFeedPost>();
    [...publicPosts, ...ownPosts, ...targetedPosts].forEach((post) => {
      map.set(post.id, post);
    });
    return Array.from(map.values()).sort((a, b) => {
      const aMs = a.createdAt?.toMillis?.() ?? 0;
      const bMs = b.createdAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });
  }, [publicPosts, ownPosts, targetedPosts]);

  return {
    posts,
    loading: Boolean(viewerUid && enabled && loadedBuckets < 3),
  };
}
