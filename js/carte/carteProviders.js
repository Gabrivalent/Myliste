export const CARD_LANGUAGES = [
  { code: 'IT', label: 'IT', name: 'Italiano', flag: '🇮🇹' },
  { code: 'EN', label: 'EN', name: 'Inglese', flag: '🇬🇧' },
  { code: 'JP', label: 'JP', name: 'Giapponese', flag: '🇯🇵' },
  { code: 'CN', label: 'CN', name: 'Cinese', flag: '🇨🇳' },
  { code: 'FR', label: 'FR', name: 'Francese', flag: '🇫🇷' },
  { code: 'DE', label: 'DE', name: 'Tedesco', flag: '🇩🇪' },
  { code: 'ES', label: 'ES', name: 'Spagnolo', flag: '🇪🇸' },
  { code: 'KR', label: 'KR', name: 'Coreano', flag: '🇰🇷' }
];

export const CARD_CONDITIONS = [
  { code: 'NM', label: 'NM - Near Mint' },
  { code: 'LP', label: 'LP - Light Played' },
  { code: 'GD', label: 'GD - Good' },
  { code: 'PO', label: 'PO - Poor' }
];

export const PRESET_GAMES = [
  'Pokémon TCG',
  'Yu-Gi-Oh!',
  'Magic: The Gathering',
  'One Piece TCG',
  'Disney Lorcana'
];

export function getVariantsForGame(gameName) {
  const g = (gameName || '').toLowerCase();
  if (g.includes('pok')) {
    return ['Normal', 'Reverse Holo', 'Holo', 'Holo ex / Full Art', '1ª Edizione', 'Promo'];
  }
  if (g.includes('yugi') || g.includes('yu-gi')) {
    return ['Common', 'Rare', 'Super Rare', 'Ultra Rare', 'Secret Rare', '1ª Edizione', 'Collector / QCR'];
  }
  if (g.includes('magic') || g.includes('mtg')) {
    return ['Normal', 'Foil', 'Etched Foil', 'Borderless', 'Extended Art', 'Showcase'];
  }
  if (g.includes('one piece')) {
    return ['Normal', 'Foil', 'Parallel / Alt Art', 'Manga Rare', 'Promo'];
  }
  if (g.includes('lorcana')) {
    return ['Normal', 'Cold Foil', 'Enchanted', 'Promo'];
  }
  return ['Normal', 'Holo', 'Reverse Holo', 'Foil', '1ª Edizione', 'Promo'];
}

export function getLanguageFlag(langCode) {
  const found = CARD_LANGUAGES.find((l) => l.code === String(langCode || '').toUpperCase());
  return found ? found.flag : '🌐';
}

const providerSetsCache = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tcgdexLangToCardLang(apiLang) {
  if (apiLang === 'it') return 'IT';
  if (apiLang === 'ja') return 'JP';
  if (apiLang === 'zh-cn' || apiLang === 'zh-tw' || apiLang === 'zh') return 'CN';
  if (apiLang === 'fr') return 'FR';
  if (apiLang === 'de') return 'DE';
  if (apiLang === 'es') return 'ES';
  return 'EN';
}

function isPokemonSecretOrSubset(localId, officialCount) {
  const raw = String(localId || '').trim();
  if (!raw) return false;
  if (/^(TG|GG|SV|SH)/i.test(raw)) return true;
  if (officialCount > 0) {
    const match = raw.match(/^0*(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > officialCount) return true;
    }
  }
  return false;
}

export async function enrichTcgdexRarities(cards, lang = 'it', onProgress) {
  const targets = cards.filter((c) => c.external_id && !c.rarity);
  const total = targets.length;
  if (total === 0) return cards;

  const CONCURRENCY = 6;
  let done = 0;

  for (let i = 0; i < total; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async (card) => {
      try {
        const res = await fetch(`https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards/${encodeURIComponent(card.external_id)}`);
        if (res.ok) {
          const detail = await res.json();
          if (detail && detail.rarity) {
            card.rarity = String(detail.rarity);
          }
        }
      } catch {
      } finally {
        done += 1;
      }
    }));

    if (onProgress) {
      onProgress(done, total);
    }
    if (i + CONCURRENCY < total) {
      await sleep(60);
    }
  }

  return cards;
}

export const CARD_PROVIDERS = {
  pokemon_tcgdex: {
    id: 'pokemon_tcgdex',
    label: 'Pokémon TCG (TCGdex)',
    gameName: 'Pokémon TCG',
    supportsLanguage: true,
    supportsRarityEnrich: true,
    languages: [
      { value: 'it', label: 'Italiano (IT)' },
      { value: 'en', label: 'English (EN)' },
      { value: 'ja', label: '日本語 (JP)' },
      { value: 'zh-cn', label: '中文 (CN)' }
    ],
    defaultLanguage: 'it',

    async fetchSets(lang = 'it') {
      const cacheKey = `tcgdex_${lang}`;
      if (providerSetsCache.has(cacheKey)) {
        return providerSetsCache.get(cacheKey);
      }

      const res = await fetch(`https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/sets`);
      if (!res.ok) throw new Error(`TCGdex HTTP ${res.status}`);
      const rawSets = await res.json();

      const normalized = (Array.isArray(rawSets) ? rawSets : [])
        .map((s) => ({
          externalId: s.id,
          code: s.id ? String(s.id).toUpperCase() : '',
          name: s.name || s.id || 'Set Pokémon',
          cardCount: Number(s.cardCount?.total || s.cardCount?.official || 0),
          officialCount: Number(s.cardCount?.official || 0),
          releaseDate: s.releaseDate || '',
          coverUrl: s.logo ? `${s.logo}.webp` : (s.symbol ? `${s.symbol}.webp` : ''),
          lang
        }))
        .reverse();

      providerSetsCache.set(cacheKey, normalized);
      return normalized;
    },

    async fetchSetCards(setMeta, onProgress) {
      const lang = setMeta.lang || 'it';
      if (onProgress) onProgress(`Scaricamento carte "${setMeta.name}" da TCGdex...`);

      const res = await fetch(`https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/sets/${encodeURIComponent(setMeta.externalId)}`);
      if (!res.ok) throw new Error(`TCGdex Set HTTP ${res.status}`);
      const detail = await res.json();

      const defaultLang = tcgdexLangToCardLang(lang);
      const officialCount = Number(detail.cardCount?.official || setMeta.officialCount || 0);
      const cardsList = Array.isArray(detail.cards) ? detail.cards : [];

      const mappedCards = cardsList.map((c) => {
        const localId = c.localId != null ? String(c.localId) : '';
        return {
          external_id: c.id || '',
          number: localId,
          name: c.name || 'Carta Pokémon',
          rarity: c.rarity || '',
          image_url: c.image ? `${c.image}/high.webp` : '',
          is_secret: isPokemonSecretOrSubset(localId, officialCount),
          owned: false,
          quantity: 0,
          language: defaultLang,
          variant: 'Normal',
          condition: 'NM',
          notes: ''
        };
      });

      const coverUrl = detail.logo
        ? `${detail.logo}.webp`
        : (setMeta.coverUrl || (mappedCards.find((c) => c.image_url)?.image_url || ''));

      return {
        set: {
          game: 'Pokémon TCG',
          code: (detail.id || setMeta.code || '').toUpperCase(),
          name: detail.name || setMeta.name,
          cover_url: coverUrl,
          is_custom: false
        },
        meta: {
          providerId: 'pokemon_tcgdex',
          lang,
          officialCount,
          supportsRarityEnrich: true
        },
        cards: mappedCards
      };
    }
  },

  yugioh_ygoprodeck: {
    id: 'yugioh_ygoprodeck',
    label: 'Yu-Gi-Oh! (YGOPRODeck)',
    gameName: 'Yu-Gi-Oh!',
    supportsLanguage: true,
    supportsRarityEnrich: false,
    languages: [
      { value: 'IT', label: 'Salva come IT' },
      { value: 'EN', label: 'Salva come EN' },
      { value: 'JP', label: 'Salva come JP' },
      { value: 'CN', label: 'Salva come CN' }
    ],
    defaultLanguage: 'IT',

    async fetchSets(lang = 'IT') {
      const cacheKey = 'ygoprodeck_sets';
      let baseList = providerSetsCache.get(cacheKey);

      if (!baseList) {
        const res = await fetch('https://db.ygoprodeck.com/api/v7/cardsets.php');
        if (!res.ok) throw new Error(`YGOPRODeck HTTP ${res.status}`);
        const rawSets = await res.json();

        baseList = (Array.isArray(rawSets) ? rawSets : [])
          .filter((s) => s.set_name)
          .map((s) => ({
            externalId: s.set_name,
            code: s.set_code || '',
            name: s.set_name,
            cardCount: Number(s.num_of_cards) || 0,
            releaseDate: s.tcg_date || '',
            coverUrl: s.set_image || ''
          }))
          .sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));

        providerSetsCache.set(cacheKey, baseList);
      }

      return baseList.map((s) => ({ ...s, lang }));
    },

    async fetchSetCards(setMeta, onProgress) {
      if (onProgress) onProgress(`Scaricamento carte "${setMeta.name}" da YGOPRODeck...`);
      await sleep(80);

      const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset=${encodeURIComponent(setMeta.externalId)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`YGOPRODeck Set HTTP ${res.status}`);
      const json = await res.json();

      const rawCards = Array.isArray(json.data) ? json.data : [];
      const defaultLang = setMeta.lang || 'IT';
      const mappedCards = [];

      rawCards.forEach((c) => {
        const matchingSets = (c.card_sets || []).filter(
          (cs) => (cs.set_name || '').toLowerCase() === setMeta.name.toLowerCase()
        );
        const primaryImg = (c.card_images && c.card_images[0])
          ? (c.card_images[0].image_url || c.card_images[0].image_url_small || '')
          : '';

        if (matchingSets.length > 0) {
          const seenCodes = new Set();
          matchingSets.forEach((ms) => {
            const uniqueKey = `${ms.set_code || ''}_${ms.set_rarity || ''}`;
            if (seenCodes.has(uniqueKey)) return;
            seenCodes.add(uniqueKey);
            const rarityStr = ms.set_rarity || '';
            const isAlt = /(secret|collector|quarter|ultimate|ghost|starlight|ultra)/i.test(rarityStr);

            mappedCards.push({
              external_id: String(c.id || ''),
              number: ms.set_code || '',
              name: c.name || 'Carta Yu-Gi-Oh!',
              rarity: rarityStr,
              image_url: primaryImg,
              is_secret: isAlt,
              owned: false,
              quantity: 0,
              language: defaultLang,
              variant: rarityStr || 'Common',
              condition: 'NM',
              notes: ''
            });
          });
        } else {
          mappedCards.push({
            external_id: String(c.id || ''),
            number: setMeta.code || '',
            name: c.name || 'Carta Yu-Gi-Oh!',
            rarity: '',
            image_url: primaryImg,
            is_secret: false,
            owned: false,
            quantity: 0,
            language: defaultLang,
            variant: 'Common',
            condition: 'NM',
            notes: ''
          });
        }
      });

      return {
        set: {
          game: 'Yu-Gi-Oh!',
          code: setMeta.code || '',
          name: setMeta.name,
          cover_url: setMeta.coverUrl || (mappedCards.find((c) => c.image_url)?.image_url || ''),
          is_custom: false
        },
        meta: {
          providerId: 'yugioh_ygoprodeck',
          lang: defaultLang,
          officialCount: 0,
          supportsRarityEnrich: false
        },
        cards: mappedCards
      };
    }
  },

  magic_scryfall: {
    id: 'magic_scryfall',
    label: 'Magic: The Gathering (Scryfall)',
    gameName: 'Magic: The Gathering',
    supportsLanguage: true,
    supportsRarityEnrich: false,
    languages: [
      { value: 'IT', label: 'Salva come IT' },
      { value: 'EN', label: 'Salva come EN' },
      { value: 'JP', label: 'Salva come JP' },
      { value: 'CN', label: 'Salva come CN' }
    ],
    defaultLanguage: 'EN',

    async fetchSets(lang = 'EN') {
      const cacheKey = 'scryfall_sets';
      let baseList = providerSetsCache.get(cacheKey);

      if (!baseList) {
        const res = await fetch('https://api.scryfall.com/sets');
        if (!res.ok) throw new Error(`Scryfall HTTP ${res.status}`);
        const json = await res.json();

        baseList = (Array.isArray(json.data) ? json.data : [])
          .filter((s) => (s.card_count || 0) > 0 && !s.digital)
          .map((s) => ({
            externalId: s.code,
            code: (s.code || '').toUpperCase(),
            name: s.name || s.code,
            cardCount: Number(s.card_count) || 0,
            releaseDate: s.released_at || '',
            coverUrl: s.icon_svg_uri || '',
            searchUri: s.search_uri || ''
          }));

        providerSetsCache.set(cacheKey, baseList);
      }

      return baseList.map((s) => ({ ...s, lang }));
    },

    async fetchSetCards(setMeta, onProgress) {
      const defaultLang = setMeta.lang || 'EN';
      const mappedCards = [];
      let nextUrl = setMeta.searchUri || `https://api.scryfall.com/cards/search?order=set&q=e%3A${encodeURIComponent(setMeta.externalId)}&unique=prints`;
      let page = 1;

      while (nextUrl) {
        if (onProgress) onProgress(`Scaricamento "${setMeta.name}" (pagina ${page})...`);
        const res = await fetch(nextUrl);
        if (!res.ok) throw new Error(`Scryfall Cards HTTP ${res.status}`);
        const json = await res.json();

        (json.data || []).forEach((c) => {
          const imgObj = c.image_uris || (c.card_faces && c.card_faces[0]?.image_uris) || {};
          const imageUrl = imgObj.normal || imgObj.large || imgObj.small || '';
          const rarityLabel = c.rarity ? (c.rarity.charAt(0).toUpperCase() + c.rarity.slice(1)) : '';
          const frameEffects = Array.isArray(c.frame_effects) ? c.frame_effects : [];
          const isAlt = c.border_color === 'borderless' ||
            Boolean(c.full_art) ||
            frameEffects.some((fe) => ['showcase', 'extendedart', 'etched', 'inverted'].includes(fe));

          mappedCards.push({
            external_id: c.id || '',
            number: c.collector_number || '',
            name: c.printed_name || c.name || 'Carta Magic',
            rarity: rarityLabel,
            image_url: imageUrl,
            is_secret: isAlt,
            owned: false,
            quantity: 0,
            language: defaultLang,
            variant: isAlt ? 'Showcase / Alt' : 'Normal',
            condition: 'NM',
            notes: ''
          });
        });

        nextUrl = json.has_more ? json.next_page : null;
        page += 1;
        if (nextUrl) await sleep(120);
      }

      return {
        set: {
          game: 'Magic: The Gathering',
          code: setMeta.code || '',
          name: setMeta.name,
          cover_url: mappedCards.find((c) => c.image_url)?.image_url || setMeta.coverUrl || '',
          is_custom: false
        },
        meta: {
          providerId: 'magic_scryfall',
          lang: defaultLang,
          officialCount: 0,
          supportsRarityEnrich: false
        },
        cards: mappedCards
      };
    }
  }
};

export function getProvidersList() {
  return Object.values(CARD_PROVIDERS);
}

export function exportSetToJson(setObj, cards) {
  const payload = {
    format: 'myliste_carte_set_v1',
    exportedAt: new Date().toISOString(),
    set: {
      game: setObj.game,
      code: setObj.code,
      name: setObj.name,
      cover_url: setObj.cover_url,
      is_custom: setObj.is_custom
    },
    cards: (cards || []).map((c) => ({
      external_id: c.external_id || '',
      number: c.number || '',
      name: c.name || '',
      rarity: c.rarity || '',
      image_url: c.image_url || '',
      owned: Boolean(c.owned),
      quantity: Number(c.quantity) || 0,
      language: c.language || 'IT',
      variant: c.variant || 'Normal',
      condition: c.condition || 'NM',
      notes: c.notes || ''
    }))
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (setObj.name || 'set').toLowerCase().replace(/[^a-z0-9]+/gi, '_');
  a.href = url;
  a.download = `myliste_carte_${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseImportedSetJson(rawText, fallbackMeta = {}) {
  const parsed = JSON.parse(rawText);
  const bundles = [];

  if (Array.isArray(parsed)) {
    bundles.push({
      set: {
        game: fallbackMeta.game || 'Raccolta Custom',
        code: fallbackMeta.code || '',
        name: fallbackMeta.name || 'Raccolta Importata',
        cover_url: fallbackMeta.cover_url || '',
        is_custom: true
      },
      cards: parsed
    });
  } else if (parsed && Array.isArray(parsed.sets)) {
    parsed.sets.forEach((entry) => {
      if (!entry || !entry.set) return;
      bundles.push({
        set: {
          game: entry.set.game || fallbackMeta.game || 'Altro',
          code: entry.set.code || '',
          name: entry.set.name || 'Set Importato',
          cover_url: entry.set.cover_url || '',
          is_custom: entry.set.is_custom !== false
        },
        cards: Array.isArray(entry.cards) ? entry.cards : []
      });
    });
  } else if (parsed && Array.isArray(parsed.cards)) {
    const s = parsed.set || {};
    bundles.push({
      set: {
        game: s.game || fallbackMeta.game || 'Altro',
        code: s.code || fallbackMeta.code || '',
        name: s.name || fallbackMeta.name || 'Raccolta Importata',
        cover_url: s.cover_url || fallbackMeta.cover_url || '',
        is_custom: s.is_custom !== false
      },
      cards: parsed.cards
    });
  } else {
    throw new Error('Formato JSON non riconosciuto. Usa un file esportato da Myliste o un array di carte.');
  }

  return bundles.map((b) => ({
    set: b.set,
    cards: b.cards.map((c) => ({
      external_id: c.external_id || c.id || '',
      number: c.number != null ? String(c.number) : '',
      name: c.name || c.title || 'Senza nome',
      rarity: c.rarity || '',
      image_url: c.image_url || c.imageUrl || c.image || '',
      owned: Boolean(c.owned),
      quantity: c.owned ? Math.max(1, Number(c.quantity) || 1) : (Number(c.quantity) || 0),
      language: c.language || 'IT',
      variant: c.variant || 'Normal',
      condition: c.condition || 'NM',
      notes: c.notes || ''
    }))
  }));
}
