import { describe, it, expect } from 'vitest';
import { matchShopLinks, shopUrlFor } from '../src/services/shopLinks.js';

const prod = (slug, name, links = []) => ({ slug, name, permalink: `https://shop.curiosityuntamed.com/product/${slug}/`,
  short_description: links.map((l) => `<a href="${l}">Here</a>`).join('') });
const products = [
  prod('airplanes-badge', 'Airplanes Badge', ['https://curiosityuntamed.com/badges/airplane-badge/']),          // links back, other slug
  prod('animals-specific-badge', 'Animals (Specific) Badge', ['https://curiosityuntamed.com/badges/animals-specific-badge/']),
  prod('bison-badge', 'Bison Badge', ['https://curiosityuntamed.com/badges/animals-specific-badge/']),        // several link back
  prod('about-me', 'About Me', []),                                                                          // no link back
  prod('laundry-badge', 'Laundry Badge', []),
];
const badges = [
  { id: 1, name: 'Airplanes', source_url: 'https://curiosityuntamed.com/badges/airplane-badge/' },
  { id: 2, name: 'Animals (Specific)', source_url: 'https://curiosityuntamed.com/badges/animals-specific-badge/' },
  { id: 3, name: 'About Me', source_url: 'https://curiosityuntamed.com/badges/about-me-badge/' },
  { id: 4, name: 'Laundry', source_url: 'https://curiosityuntamed.com/badges/8123-2/' },
  { id: 5, name: 'Fast Food', source_url: 'https://curiosityuntamed.com/badges/fast-food-badge/' },
];

describe('badge links to the Curiosity Untamed shop', () => {
  it('matches by link back, then name among several, then the naming rule, then the name', () => {
    const m = matchShopLinks(badges, products);
    expect(m.get(1)).toBe('https://shop.curiosityuntamed.com/product/airplanes-badge/');
    expect(m.get(2)).toBe('https://shop.curiosityuntamed.com/product/animals-specific-badge/');
    expect(m.get(3)).toBe('https://shop.curiosityuntamed.com/product/about-me/');            // about-me-badge → about-me
    expect(m.get(4)).toBe('https://shop.curiosityuntamed.com/product/laundry-badge/');       // by its name
    expect(m.has(5)).toBe(false);
  });
  it('falls back to a shop search for the name', () => {
    expect(shopUrlFor({ shop_url: null, name: 'Fast Food' })).toBe('https://shop.curiosityuntamed.com/?s=Fast+Food&post_type=product');
    expect(shopUrlFor({ shop_url: null, name: 'Food (Specific)' })).toBe('https://shop.curiosityuntamed.com/?s=Food&post_type=product');
    expect(shopUrlFor({ shop_url: 'https://x/', name: 'X' })).toBe('https://x/');
  });
});
