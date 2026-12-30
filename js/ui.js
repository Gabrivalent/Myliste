export const CATEGORY_COLORS = ['#38bdf8', '#c084fc', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#fb923c'];

export const CATEGORY_CONFIG = {
  manga: {
    showVolume: true,
    showFormVolume: true,
    volumeLabel: 'Numero / Vol.',
    volumePlaceholder: 'Es. 15 (vuoto se unico)',
    showChapter: true,
    chapterLabel: 'Capitolo / Progresso',
    showIsbn: true,
    showVariant: true,
    showShelf3D: true,
    calcGaps: true,
    readLabel: 'Letto',
    isEpisodic: false
  },
  comics: {
    showVolume: true,
    showFormVolume: true,
    volumeLabel: 'Numero / Vol.',
    volumePlaceholder: 'Es. 15 (vuoto se unico)',
    showChapter: true,
    chapterLabel: 'Capitolo / Progresso',
    showIsbn: true,
    showVariant: true,
    showShelf3D: true,
    calcGaps: true,
    readLabel: 'Letto',
    isEpisodic: false
  },
  libri: {
    showVolume: true,
    showFormVolume: true,
    volumeLabel: 'Numero / Vol.',
    volumePlaceholder: 'Opzionale (es. saga)',
    showChapter: true,
    chapterLabel: 'Capitolo / Pagina',
    showIsbn: true,
    showVariant: false,
    showShelf3D: true,
    calcGaps: false,
    readLabel: 'Letto',
    isEpisodic: false
  },
  serie: {
    showVolume: true,
    showFormVolume: false,
    volumeLabel: 'Stagione',
    volumePlaceholder: 'Es. 1',
    showChapter: true,
    chapterLabel: 'Episodio',
    showIsbn: false,
    showVariant: false,
    showShelf3D: false,
    calcGaps: false,
    readLabel: 'Visto',
    isEpisodic: true
  },
  videogiochi: {
    showVolume: false,
    showFormVolume: false,
    volumeLabel: 'Piattaforma',
    volumePlaceholder: 'Es. PC, PS5...',
    showChapter: false,
    chapterLabel: 'Progresso',
    showIsbn: false,
    showVariant: false,
    showShelf3D: false,
    calcGaps: false,
    readLabel: 'Giocato',
    isEpisodic: false
  },
  film: {
    showVolume: false,
    showFormVolume: false,
    volumeLabel: 'Formato',
    volumePlaceholder: 'Es. 4K, Blu-Ray...',
    showChapter: false,
    chapterLabel: 'Progresso',
    showIsbn: false,
    showVariant: false,
    showShelf3D: false,
    calcGaps: false,
    readLabel: 'Visto',
    isEpisodic: false
  },
  default: {
    showVolume: true,
    showFormVolume: true,
    volumeLabel: 'Numero / Vol.',
    volumePlaceholder: 'Es. 15 (vuoto se unico)',
    showChapter: true,
    chapterLabel: 'Capitolo / Progresso',
    showIsbn: true,
    showVariant: false,
    showShelf3D: false,
    calcGaps: true,
    readLabel: 'Completato',
    isEpisodic: false
  }
};

export function getCategoryConfig(catName) {
  if (!catName) return CATEGORY_CONFIG.default;
  const normalized = catName.trim().toLowerCase();
  if (normalized.includes('manga')) return CATEGORY_CONFIG.manga;
  if (normalized.includes('comic') || normalized.includes('fumett')) return CATEGORY_CONFIG.comics;
  if (normalized.includes('libr')) return CATEGORY_CONFIG.libri;
  if (normalized.includes('serie') || normalized.includes('anime')) return CATEGORY_CONFIG.serie;
  if (normalized.includes('videogioc') || normalized.includes('game')) return CATEGORY_CONFIG.videogiochi;
  if (normalized.includes('film')) return CATEGORY_CONFIG.film;
  return CATEGORY_CONFIG.default;
}

export function getCategoryColor(catName) {
  if (!catName) return '#38bdf8';
  const normalized = catName.trim().toLowerCase();
  if (normalized.includes('manga')) return '#38bdf8';
  if (normalized.includes('comic') || normalized.includes('fumett')) return '#f472b6';
  if (normalized.includes('videogioc') || normalized.includes('game')) return '#c084fc';
  if (normalized.includes('film')) return '#f59e0b';
  if (normalized.includes('serie')) return '#fb923c';
  if (normalized.includes('libr')) return '#34d399';
  let hash = 0;
  for (let i = 0; i < catName.length; i++) {
    hash = catName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % CATEGORY_COLORS.length;
  return CATEGORY_COLORS[index];
}

export function getScoreColor(rating) {
  if (rating === null || rating === undefined || isNaN(Number(rating))) {
    return '#475569';
  }
  const clamped = Math.max(0, Math.min(100, Number(rating)));
  const hue = Math.round((clamped / 100) * 145);
  return `hsl(${hue}, 82%, 52%)`;
}

export function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  const date = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
  return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

export function getDateStatus(dateStr) {
  if (!dateStr) return { colorClass: 'status-orange', label: '', isToday: false, badgeType: 'standard', badgeText: '' };

  const todayStr = getTodayString();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayDate = new Date(ty, tm - 1, td);

  const [iy, im, id] = dateStr.split('-').map(Number);
  const itemDate = new Date(iy, im - 1, id);

  const diffTime = itemDate - todayDate;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return { colorClass: 'status-today', label: id, isToday: true, badgeType: 'today', badgeText: 'OGGI' };
  } else if (diffDays === -1) {
    return { colorClass: 'status-green', label: id, isToday: false, badgeType: 'yesterday', badgeText: 'IERI' };
  } else if (diffDays > 0 && diffDays <= 7) {
    return { colorClass: 'status-red', label: id, isToday: false, badgeType: 'countdown', badgeText: `-${diffDays} gg` };
  } else if (diffDays < 0) {
    return { colorClass: 'status-green', label: id, isToday: false, badgeType: 'standard', badgeText: formatDisplayDate(dateStr) };
  } else {
    return { colorClass: 'status-red', label: id, isToday: false, badgeType: 'standard', badgeText: formatDisplayDate(dateStr) };
  }
}

export function getMonthYearTitle(dateStr) {
  const [y, m] = dateStr.split('-');
  const date = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
  const monthName = date.toLocaleDateString('it-IT', { month: 'long' });
  return monthName.charAt(0).toUpperCase() + monthName.slice(1);
}

export function getScoreBadgeClass(rating) {
  if (rating >= 90) return 'score-top';
  if (rating >= 80) return 'score-high';
  if (rating >= 70) return 'score-good';
  if (rating >= 50) return 'score-mid';
  return 'score-low';
}

export function cleanVolumeNumber(rawNum) {
  if (!rawNum) return '';
  const trimmed = String(rawNum).trim();
  if (/^(n|none|u|unico|-)$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function formatDisplayTitle(item) {
  const num = cleanVolumeNumber(item.number);
  if (!num) {
    return item.title;
  }
  return `${item.title} #${num}`;
}

export function getCoverFallbackText(item) {
  const cleanNum = cleanVolumeNumber(item.number);
  if (cleanNum && cleanNum.length <= 3) return cleanNum;
  const title = (item.title || '?').trim();
  return title.charAt(0).toUpperCase();
}

export function renderRatingRingHtml(rating, unplayed) {
  const size = 50;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  if (unplayed || rating === null || rating === undefined || isNaN(Number(rating))) {
    return `
      <div class="rating-ring unrated" title="Da iniziare / Non valutato">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
          <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke-width="${stroke}" />
        </svg>
        <div class="rating-ring-text">—</div>
      </div>
    `;
  }

  const clamped = Math.max(0, Math.min(100, Math.round(Number(rating))));
  const offset = circumference - (clamped / 100) * circumference;
  const color = getScoreColor(clamped);

  return `
    <div class="rating-ring" title="Voto: ${clamped}/100">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
        <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke-width="${stroke}" />
        <circle class="ring-progress" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke-width="${stroke}"
          stroke="${color}"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${offset}" />
      </svg>
      <div class="rating-ring-text" style="color:${color};">
        <span class="ring-num">${clamped}</span>
        <span class="ring-sub">/100</span>
      </div>
    </div>
  `;
}

export function calculateMissingGaps(volumesArray) {
  const nums = volumesArray
    .filter(v => !v.isVariant)
    .map(v => parseInt(cleanVolumeNumber(v.number), 10))
    .filter(n => !isNaN(n) && n > 0);

  if (nums.length < 2) return [];

  nums.sort((a, b) => a - b);
  const min = nums[0];
  const max = nums[nums.length - 1];
  const presentSet = new Set(nums);
  const missing = [];

  for (let i = min; i <= max; i++) {
    if (!presentSet.has(i)) {
      missing.push(i);
    }
  }
  return missing;
}
