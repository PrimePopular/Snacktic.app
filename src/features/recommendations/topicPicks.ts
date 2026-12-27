import { supabase } from '../../services/database';

/** The things people can say they are into. The names match the hidden topic tags on posts. */
export const TOPIC_CHOICES: { id: string; label: string; emoji: string }[] = [
  { id: 'food', label: 'Food', emoji: '🍛' }, { id: 'football', label: 'Football', emoji: '⚽' }, { id: 'school', label: 'School', emoji: '📚' },
  { id: 'love', label: 'Love and relationships', emoji: '💕' }, { id: 'hostel', label: 'Hostel life', emoji: '🛏️' }, { id: 'music', label: 'Music', emoji: '🎧' },
  { id: 'fashion', label: 'Fashion', emoji: '👟' }, { id: 'tech', label: 'Tech and games', emoji: '💻' }, { id: 'money', label: 'Money and hustle', emoji: '💸' },
  { id: 'faith', label: 'Faith', emoji: '🙏' }, { id: 'funny', label: 'Jokes and memes', emoji: '😂' }, { id: 'events', label: 'Parties and events', emoji: '🎉' },
  { id: 'health', label: 'Health and fitness', emoji: '💪' }, { id: 'news', label: 'Campus news', emoji: '📰' },
];

export interface InterestState { asked: boolean; picks: string[] }

export async function myInterestState(): Promise<InterestState | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_interest_state');
  return error ? null : (data as InterestState);
}
export async function setMyInterests(topics: string[], skip = false): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('set_my_interests', { p_topics: topics, p_skip: skip });
  if (error) throw new Error(error.message);
}
