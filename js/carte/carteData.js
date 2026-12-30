import { supabaseClient, currentUser } from '../supabase.js';

const CACHE_KEY = 'myliste_carte_cache_v1';
const CHUNK_SIZE = 250;

export const carteState = {
  sets: [],
  cardsBySet: {},
  loaded: false,
  loading: false
};

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function resolveUserId() {
  if (currentUser && currentUser.id) return currentUser.id;
  if (!supabaseClient) return null;
  try {
    const { data } = await supabaseClient.auth.getUser();
    return data?.user?.id || null;
  } catch {
    return null;
  }
}

export function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.sets) && parsed.cardsBySet && typeof parsed.cardsBySet === 'object') {
      carteState.sets = parsed.sets;
      carteState.cardsBySet = parsed.cardsBySet;
      return true;
    }
  } catch (err) {
    console.warn('Errore lettura cache carte:', err);
  }
  return false;
}

export function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      sets: carteState.sets,
      cardsBySet: carteState.cardsBySet,
      updatedAt: Date.now()
    }));
  } catch (err) {
    console.warn('Errore salvataggio cache carte:', err);
  }
}

function normalizeSetRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    game: row.game || 'Altro',
    code: row.code || '',
    name: row.name || 'Senza nome',
    cover_url: row.cover_url || '',
    is_custom: Boolean(row.is_custom),
    total_cards: Number(row.total_cards) || 0,
    sort_order: Number(row.sort_order) || 0,
    created_at: row.created_at || new Date().toISOString()
  };
}

function normalizeCardRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    set_id: row.set_id,
    external_id: row.external_id || '',
    number: row.number != null ? String(row.number) : '',
    name: row.name || 'Senza nome',
    rarity: row.rarity || '',
    image_url: row.image_url || '',
    owned: Boolean(row.owned),
    quantity: Number(row.quantity) || 0,
    language: row.language || 'IT',
    variant: row.variant || 'Normal',
    condition: row.condition || 'NM',
    notes: row.notes || '',
    created_at: row.created_at || new Date().toISOString()
  };
}

export function compareCardNumbers(a, b) {
  const strA = String(a?.number || '').trim();
  const strB = String(b?.number || '').trim();
  const matchA = strA.match(/^([A-Za-z]*)(\d+)(.*)$/);
  const matchB = strB.match(/^([A-Za-z]*)(\d+)(.*)$/);

  if (matchA && matchB) {
    const prefixDiff = matchA[1].localeCompare(matchB[1]);
    if (prefixDiff !== 0) return prefixDiff;
    const numDiff = parseInt(matchA[2], 10) - parseInt(matchB[2], 10);
    if (numDiff !== 0) return numDiff;
    return matchA[3].localeCompare(matchB[3]);
  }
  if (matchA) return -1;
  if (matchB) return 1;
  return strA.localeCompare(strB, 'it', { numeric: true });
}

export function getCardThumbUrl(card) {
  const url = (card?.image_url || '').trim();
  if (!url) return '';
  if (url.includes('assets.tcgdex.net')) {
    if (url.endsWith('/high.webp')) return url.replace('/high.webp', '/low.webp');
    if (url.endsWith('/high.png')) return url.replace('/high.png', '/low.webp');
    if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) return `${url}/low.webp`;
  }
  if (url.includes('images.ygoprodeck.com/images/cards/')) {
    return url.replace('/images/cards/', '/images/cards_small/');
  }
  return url;
}

export function getCardHighResUrl(card) {
  const url = (card?.image_url || '').trim();
  if (!url) return '';
  if (url.includes('assets.tcgdex.net')) {
    if (url.endsWith('/low.webp')) return url.replace('/low.webp', '/high.webp');
    if (url.endsWith('/low.png')) return url.replace('/low.png', '/high.webp');
    if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) return `${url}/high.webp`;
  }
  if (url.includes('images.ygoprodeck.com/images/cards_small/')) {
    return url.replace('/images/cards_small/', '/images/cards/');
  }
  return url;
}

export async function loadCarteData(force = false) {
  if (carteState.loading) return carteState;
  if (!carteState.loaded) {
    loadCache();
  }
  if (carteState.loaded && !force) return carteState;

  const userId = await resolveUserId();
  if (!supabaseClient || !userId) {
    carteState.loaded = true;
    return carteState;
  }

  carteState.loading = true;
  try {
    const { data: setsRows, error: setsErr } = await supabaseClient
      .from('card_sets')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (setsErr) throw setsErr;

    const allCards = [];
    const pageSize = 1000;
    let from = 0;
    let keepFetching = true;

    while (keepFetching) {
      const { data: cardsPage, error: cardsErr } = await supabaseClient
        .from('cards')
        .select('*')
        .eq('user_id', userId)
        .range(from, from + pageSize - 1);

      if (cardsErr) throw cardsErr;
      if (cardsPage && cardsPage.length > 0) {
        allCards.push(...cardsPage);
        from += pageSize;
        if (cardsPage.length < pageSize) keepFetching = false;
      } else {
        keepFetching = false;
      }
    }

    const grouped = {};
    (setsRows || []).forEach((s) => {
      grouped[s.id] = [];
    });

    allCards.forEach((c) => {
      const card = normalizeCardRow(c);
      if (!grouped[card.set_id]) grouped[card.set_id] = [];
      grouped[card.set_id].push(card);
    });

    Object.keys(grouped).forEach((setId) => {
      grouped[setId].sort(compareCardNumbers);
    });

    carteState.sets = (setsRows || []).map(normalizeSetRow);
    carteState.cardsBySet = grouped;
    carteState.loaded = true;
    saveCache();
  } catch (err) {
    console.error('Errore caricamento carte da Supabase:', err);
  } finally {
    carteState.loading = false;
  }

  return carteState;
}

export async function createCardSet(setInput, initialCards = []) {
  const userId = await resolveUserId();
  const setId = generateUuid();
  const now = new Date().toISOString();

  const newSet = normalizeSetRow({
    id: setId,
    user_id: userId || '',
    game: (setInput.game || 'Altro').trim(),
    code: (setInput.code || '').trim(),
    name: (setInput.name || 'Nuova Raccolta').trim(),
    cover_url: (setInput.cover_url || '').trim(),
    is_custom: Boolean(setInput.is_custom),
    total_cards: initialCards.length,
    sort_order: Number(setInput.sort_order) || 0,
    created_at: now
  });

  const formattedCards = initialCards.map((c) => normalizeCardRow({
    id: generateUuid(),
    user_id: userId || '',
    set_id: setId,
    external_id: c.external_id || '',
    number: c.number != null ? String(c.number) : '',
    name: (c.name || 'Senza nome').trim(),
    rarity: c.rarity || '',
    image_url: c.image_url || '',
    owned: Boolean(c.owned),
    quantity: c.owned ? Math.max(1, Number(c.quantity) || 1) : (Number(c.quantity) || 0),
    language: c.language || 'IT',
    variant: c.variant || 'Normal',
    condition: c.condition || 'NM',
    notes: c.notes || '',
    created_at: now
  })).sort(compareCardNumbers);

  if (!newSet.cover_url && formattedCards.length > 0) {
    const firstWithImg = formattedCards.find((c) => c.image_url);
    if (firstWithImg) newSet.cover_url = getCardThumbUrl(firstWithImg);
  }

  carteState.sets.unshift(newSet);
  carteState.cardsBySet[setId] = formattedCards;
  saveCache();

  if (supabaseClient && userId) {
    const { error: setErr } = await supabaseClient.from('card_sets').insert(newSet);
    if (setErr) {
      console.error('Errore salvataggio card_sets:', setErr);
      throw setErr;
    }

    for (let i = 0; i < formattedCards.length; i += CHUNK_SIZE) {
      const chunk = formattedCards.slice(i, i + CHUNK_SIZE);
      const { error: cardsErr } = await supabaseClient.from('cards').insert(chunk);
      if (cardsErr) {
        console.error('Errore inserimento batch cards:', cardsErr);
        throw cardsErr;
      }
    }
  }

  return newSet;
}

export async function updateCardSet(setId, patch) {
  const target = carteState.sets.find((s) => s.id === setId);
  if (!target) return null;

  const cleanPatch = {};
  if (patch.game !== undefined) cleanPatch.game = String(patch.game).trim() || target.game;
  if (patch.code !== undefined) cleanPatch.code = String(patch.code).trim();
  if (patch.name !== undefined) cleanPatch.name = String(patch.name).trim() || target.name;
  if (patch.cover_url !== undefined) cleanPatch.cover_url = String(patch.cover_url).trim();
  if (patch.total_cards !== undefined) cleanPatch.total_cards = Number(patch.total_cards) || 0;
  if (patch.sort_order !== undefined) cleanPatch.sort_order = Number(patch.sort_order) || 0;

  Object.assign(target, cleanPatch);
  saveCache();

  const userId = await resolveUserId();
  if (supabaseClient && userId) {
    const { error } = await supabaseClient
      .from('card_sets')
      .update(cleanPatch)
      .eq('id', setId)
      .eq('user_id', userId);
    if (error) console.error('Errore update card_sets:', error);
  }

  return target;
}

export async function deleteCardSet(setId) {
  carteState.sets = carteState.sets.filter((s) => s.id !== setId);
  delete carteState.cardsBySet[setId];
  saveCache();

  const userId = await resolveUserId();
  if (supabaseClient && userId) {
    const { error } = await supabaseClient
      .from('card_sets')
      .delete()
      .eq('id', setId)
      .eq('user_id', userId);
    if (error) console.error('Errore delete card_sets:', error);
  }
}

export async function addCardToSet(setId, cardInput) {
  const userId = await resolveUserId();
  const now = new Date().toISOString();

  const newCard = normalizeCardRow({
    id: generateUuid(),
    user_id: userId || '',
    set_id: setId,
    external_id: cardInput.external_id || '',
    number: cardInput.number != null ? String(cardInput.number).trim() : '',
    name: (cardInput.name || 'Senza nome').trim(),
    rarity: (cardInput.rarity || '').trim(),
    image_url: (cardInput.image_url || '').trim(),
    owned: Boolean(cardInput.owned),
    quantity: cardInput.owned ? Math.max(1, Number(cardInput.quantity) || 1) : 0,
    language: cardInput.language || 'IT',
    variant: cardInput.variant || 'Normal',
    condition: cardInput.condition || 'NM',
    notes: cardInput.notes || '',
    created_at: now
  });

  if (!carteState.cardsBySet[setId]) carteState.cardsBySet[setId] = [];
  carteState.cardsBySet[setId].push(newCard);
  carteState.cardsBySet[setId].sort(compareCardNumbers);

  const setObj = carteState.sets.find((s) => s.id === setId);
  if (setObj) {
    setObj.total_cards = carteState.cardsBySet[setId].length;
    if (!setObj.cover_url && newCard.image_url) {
      setObj.cover_url = getCardThumbUrl(newCard);
    }
  }
  saveCache();

  if (supabaseClient && userId) {
    const { error } = await supabaseClient.from('cards').insert(newCard);
    if (error) {
      console.error('Errore inserimento carta:', error);
      throw error;
    }
    if (setObj) {
      await supabaseClient
        .from('card_sets')
        .update({ total_cards: setObj.total_cards, cover_url: setObj.cover_url })
        .eq('id', setId)
        .eq('user_id', userId);
    }
  }

  return newCard;
}

export async function addCardsBatchToSet(setId, cardsInput) {
  if (!Array.isArray(cardsInput) || cardsInput.length === 0) return [];
  const userId = await resolveUserId();
  const now = new Date().toISOString();

  const newCards = cardsInput.map((c) => normalizeCardRow({
    id: generateUuid(),
    user_id: userId || '',
    set_id: setId,
    external_id: c.external_id || '',
    number: c.number != null ? String(c.number).trim() : '',
    name: (c.name || 'Senza nome').trim(),
    rarity: (c.rarity || '').trim(),
    image_url: (c.image_url || '').trim(),
    owned: Boolean(c.owned),
    quantity: c.owned ? Math.max(1, Number(c.quantity) || 1) : 0,
    language: c.language || 'IT',
    variant: c.variant || 'Normal',
    condition: c.condition || 'NM',
    notes: c.notes || '',
    created_at: now
  }));

  if (!carteState.cardsBySet[setId]) carteState.cardsBySet[setId] = [];
  carteState.cardsBySet[setId].push(...newCards);
  carteState.cardsBySet[setId].sort(compareCardNumbers);

  const setObj = carteState.sets.find((s) => s.id === setId);
  if (setObj) {
    setObj.total_cards = carteState.cardsBySet[setId].length;
    if (!setObj.cover_url) {
      const firstImg = newCards.find((c) => c.image_url);
      if (firstImg) setObj.cover_url = getCardThumbUrl(firstImg);
    }
  }
  saveCache();

  if (supabaseClient && userId) {
    for (let i = 0; i < newCards.length; i += CHUNK_SIZE) {
      const chunk = newCards.slice(i, i + CHUNK_SIZE);
      const { error } = await supabaseClient.from('cards').insert(chunk);
      if (error) {
        console.error('Errore inserimento batch cards:', error);
        throw error;
      }
    }
    if (setObj) {
      await supabaseClient
        .from('card_sets')
        .update({ total_cards: setObj.total_cards, cover_url: setObj.cover_url })
        .eq('id', setId)
        .eq('user_id', userId);
    }
  }

  return newCards;
}

export async function updateCard(cardId, setId, patch) {
  const list = carteState.cardsBySet[setId] || [];
  const card = list.find((c) => c.id === cardId);
  if (!card) return null;

  const cleanPatch = {};
  if (patch.name !== undefined) cleanPatch.name = String(patch.name).trim() || card.name;
  if (patch.number !== undefined) cleanPatch.number = String(patch.number).trim();
  if (patch.rarity !== undefined) cleanPatch.rarity = String(patch.rarity).trim();
  if (patch.image_url !== undefined) cleanPatch.image_url = String(patch.image_url).trim();
  if (patch.owned !== undefined) cleanPatch.owned = Boolean(patch.owned);
  if (patch.quantity !== undefined) cleanPatch.quantity = Math.max(0, Number(patch.quantity) || 0);
  if (patch.language !== undefined) cleanPatch.language = String(patch.language).trim() || 'IT';
  if (patch.variant !== undefined) cleanPatch.variant = String(patch.variant).trim() || 'Normal';
  if (patch.condition !== undefined) cleanPatch.condition = String(patch.condition).trim() || 'NM';
  if (patch.notes !== undefined) cleanPatch.notes = String(patch.notes);

  Object.assign(card, cleanPatch);
  if (patch.number !== undefined) {
    list.sort(compareCardNumbers);
  }
  saveCache();

  const userId = await resolveUserId();
  if (supabaseClient && userId) {
    const { error } = await supabaseClient
      .from('cards')
      .update(cleanPatch)
      .eq('id', cardId)
      .eq('user_id', userId);
    if (error) console.error('Errore update carta:', error);
  }

  return card;
}

export async function toggleCardOwned(cardId, setId) {
  const list = carteState.cardsBySet[setId] || [];
  const card = list.find((c) => c.id === cardId);
  if (!card) return null;

  const nextOwned = !card.owned;
  const nextQuantity = nextOwned ? Math.max(1, card.quantity || 1) : 0;

  return updateCard(cardId, setId, {
    owned: nextOwned,
    quantity: nextQuantity
  });
}

export async function deleteCard(cardId, setId) {
  const list = carteState.cardsBySet[setId] || [];
  carteState.cardsBySet[setId] = list.filter((c) => c.id !== cardId);

  const setObj = carteState.sets.find((s) => s.id === setId);
  if (setObj) {
    setObj.total_cards = carteState.cardsBySet[setId].length;
  }
  saveCache();

  const userId = await resolveUserId();
  if (supabaseClient && userId) {
    const { error } = await supabaseClient
      .from('cards')
      .delete()
      .eq('id', cardId)
      .eq('user_id', userId);
    if (error) console.error('Errore delete carta:', error);

    if (setObj) {
      await supabaseClient
        .from('card_sets')
        .update({ total_cards: setObj.total_cards })
        .eq('id', setId)
        .eq('user_id', userId);
    }
  }
}

export function getSetById(setId) {
  return carteState.sets.find((s) => s.id === setId) || null;
}

export function getCardsForSet(setId) {
  return carteState.cardsBySet[setId] || [];
}

export function getSetStats(setId) {
  const cards = carteState.cardsBySet[setId] || [];
  const total = cards.length;
  const owned = cards.filter((c) => c.owned).length;
  const percent = total > 0 ? Math.round((owned / total) * 100) : 0;
  return { total, owned, missing: total - owned, percent };
}

export function getSetsByGame(game) {
  return carteState.sets
    .filter((s) => s.game === game)
    .map((s) => ({
      ...s,
      stats: getSetStats(s.id)
    }));
}

export function getGamesSummary() {
  const map = new Map();

  carteState.sets.forEach((set) => {
    const gameName = set.game || 'Altro';
    if (!map.has(gameName)) {
      map.set(gameName, {
        game: gameName,
        setCount: 0,
        owned: 0,
        total: 0,
        percent: 0,
        cover_url: ''
      });
    }
    const entry = map.get(gameName);
    const stats = getSetStats(set.id);
    entry.setCount += 1;
    entry.owned += stats.owned;
    entry.total += stats.total;
    if (!entry.cover_url && set.cover_url) {
      entry.cover_url = set.cover_url;
    }
  });

  const list = Array.from(map.values()).map((g) => ({
    ...g,
    percent: g.total > 0 ? Math.round((g.owned / g.total) * 100) : 0
  }));

  list.sort((a, b) => a.game.localeCompare(b.game, 'it'));
  return list;
}
