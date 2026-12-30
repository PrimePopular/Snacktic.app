import { useState } from 'react';
import { DetailSheet, FeedCard, useCardActions } from '../feed';
import type { ContentTag, DetailLink } from '../feed';
import { pictureUrl } from '../../services/pictures';
import { googleMapsUrl, linkLabel, phoneHref, safeLink } from '../../shared/url';
import type { EventCategory } from '../events';
import { recordInterest } from '../recommendations';
import './place.css';
import { trackOpen } from '../badges/badgeService';
import type { Place } from './places.types';
import { placeHit } from './placesService';

const PLACE_TAG: ContentTag = { kind: 'place', label: 'PLACES TO VISIT' };

interface PlaceCardProps {
  place: Place;
  category?: EventCategory;
}

/**
 * A place to visit. It is not an event: it carries a permanent PLACES TO VISIT tag with a location pin, and the event category
 * (for example Hangout) is not shown as its label. The details add a map link when the place has a position.
 */
export function PlaceCard({ place }: PlaceCardProps) {
  const [open, setOpen] = useState(false);
  const imageUrl = place.imagePath ? pictureUrl(place.imagePath) : null;
  const actions = useCardActions({
    kind: 'place',
    id: place.id,
    categoryId: place.categoryId,
    title: place.name,
    shareText: `${place.name}${place.address ? ` · ${place.address}` : ''}`,
    card: { kind: 'Place', imageUrl, lines: [place.address] },
  });

  const link = safeLink(place.link);
  const phone = phoneHref(place.phone);
  const links: DetailLink[] = [];
  if (link) links.push({ href: link, label: linkLabel(link), primary: true, onClick: () => (recordInterest(place.categoryId, 3), placeHit(place.id)) });
  if (phone) links.push({ href: phone, label: `Call ${place.phone.trim()}`, onClick: () => (recordInterest(place.categoryId, 3), placeHit(place.id)) });

  const mapUrl = googleMapsUrl({ latitude: place.latitude, longitude: place.longitude, address: place.address });
  const map = mapUrl ? { openUrl: mapUrl } : undefined;

  return (
    <>
      <FeedCard
        title={place.name}
        categoryId={place.categoryId}
        imageUrl={imageUrl}
        imagePath={place.imagePath}
        tag={PLACE_TAG}
        meta={place.address || undefined}
        saved={actions.saved}
        status={actions.status}
        onToggleSaved={actions.toggle}
        onShare={() => void actions.share()}
        extra={mapUrl ? <a className="place-go" href={mapUrl} target="_blank" rel="noopener noreferrer" onClick={() => (recordInterest(place.categoryId, 3), placeHit(place.id))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z" /><circle cx="12" cy="9.500" r="2.500" /></svg>Directions</a> : undefined}
        onOpen={() => {
          trackOpen('place', place.id);
          recordInterest(place.categoryId, 2);
          placeHit(place.id);
          setOpen(true);
        }}
      />
      <DetailSheet
        open={open}
        onClose={() => setOpen(false)}
        title={place.name}
        categoryId={place.categoryId}
        imageUrl={imageUrl}
        tag={PLACE_TAG}
        highlights={place.address ? [{ icon: 'pin', text: place.address }] : []}
        description={place.description || undefined}
        saved={actions.saved}
        status={actions.status}
        onToggleSaved={actions.toggle}
        onShare={() => void actions.share()}
        map={map}
        contact={links.length > 0 ? { heading: 'Go there or get in touch', links } : undefined}
      />
    </>
  );
}
