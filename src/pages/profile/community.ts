/**
 * Where the community lives. Add a line here for each place students can join (the full web address, starting with https://).
 * The About page shows exactly this list, and hides the Community section while it is empty.
 * Example: { name: 'WhatsApp community', url: 'https://chat.whatsapp.com/xxxx', note: 'Chat with other students' }
 */
export interface CommunityLink {
  name: string;
  url: string;
  note?: string;
}

export const COMMUNITY_LINKS: CommunityLink[] = [];
