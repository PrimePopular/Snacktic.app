import { useEffect, useState } from 'react';
import { listCommunityLinks } from '../../features/community';
import type { CommunityLink } from '../../features/community';
import { Button, Card, PageHeader } from '../../shared/components';
import './profile.css';

/** About the platform, and where the community lives. Plain language, short sections. */
export default function AboutPage() {
  const [links, setLinks] = useState<CommunityLink[]>([]);
  useEffect(() => {
    void listCommunityLinks().then(setLinks);
  }, []);
  return (
    <>
      <PageHeader title="About Snacktic" description="What it is, how it works, and where to find us." />
      <div className="legal">
        <section>
          <h2>What Snacktic is</h2>
          <p>
            Snacktic brings campus life into one app: events to go to, places to visit, campus news, games to play and rewards to win. It is made for students, and it is free to use.
          </p>
        </section>

        <section>
          <h2>Crumb Points</h2>
          <ul>
            <li>You earn Crumb Points by taking part: reading events, playing games, inviting friends and finishing the tour.</li>
            <li>You spend them in Rewards, where each reward shows its price in points.</li>
            <li>Your points and their history are kept on your account, so they follow you to a new phone.</li>
          </ul>
        </section>

        <section>
          <h2>Where to find things</h2>
          <ul>
            <li>
              <strong>Home</strong> shows what is happening now.
            </li>
            <li>
              <strong>Discover</strong> has events, places and campus News.
            </li>
            <li>
              <strong>Billboards</strong> are offers and announcements from campus businesses.
            </li>
            <li>
              <strong>Games</strong> hold the daily challenges and your progress.
            </li>
            <li>
              <strong>Rewards</strong> is where points turn into prizes.
            </li>
          </ul>
        </section>

        <section>
          <h2>Playing fair</h2>
          <p>Points are checked by the Snacktic server, not only by your phone. Please play fair so rewards stay worth winning. Read the Fair play notice for the full rules.</p>
        </section>

        {links.length > 0 && (
          <section>
            <h2>Join the community</h2>
            <div className="community-links">
              {links.map((link) => (
                <Card key={link.id} tone="warm" className="community-links__item">
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    <strong>{link.name}</strong>
                    {link.note && <span className="text-small text-secondary"> {link.note}</span>}
                  </a>
                </Card>
              ))}
            </div>
          </section>
        )}

        <p className="text-small">
          <Button variant="secondary" to="/support">
            Contact support
          </Button>
        </p>
      </div>
    </>
  );
}
