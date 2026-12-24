import type { Cosmetic } from './types';
import { sunsetBanner } from './items/sunset-banner';

export type { Cosmetic, CosmeticKind } from './types';

/** Every cosmetic that exists. To add one: create a file in ./items, import it here, add it to this list. */
export const COSMETICS: Cosmetic[] = [sunsetBanner];

export const cosmeticById = (id: string) => COSMETICS.find((c) => c.id === id);
