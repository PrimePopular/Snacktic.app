import { useCallback } from 'react';
import { navigate } from '../../core/router';
import { useMixCards } from './MixCards';
import { PostList } from './PostList';
import type { PostActions } from './PostCard';
import { listResurface, listSpread } from './spreadService';
import './spread.css';

/** The Feed on Home: the same posts, with likes, reposts and points. Opening a post or a person goes to the Feed. */
export function HomeFeed() {
  const load = useCallback((before?: string) => listSpread(before, false), []);
  const mix = useMixCards();
  const actions: PostActions = {
    onOpen: () => navigate('/billboards'),
    onRespond: () => navigate('/billboards'),
    onOpenSnacktic: () => navigate('/billboards'),
    onOpenPerson: () => navigate('/billboards'),
  };
  return (
    <section className="sp-home" aria-label="From the Feed">
      <PostList load={load} actions={actions} track resurface={listResurface} extras={mix} every={3} empty={{ title: 'Nothing here yet', text: 'Posts from students show here.' }} />
    </section>
  );
}
