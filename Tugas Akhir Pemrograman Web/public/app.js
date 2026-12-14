const grid = document.querySelector('#anime-grid');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const titleEl = document.querySelector('#section-title');
const subtitleEl = document.querySelector('#section-subtitle');
const countEl = document.querySelector('#result-count');
const loadMore = document.querySelector('#load-more');
const dialog = document.querySelector('#detail-dialog');
const detailContent = document.querySelector('#detail-content');
const toast = document.querySelector('#toast');
const state = { query: '', genre: '', page: 1, loading: false, hasNext: false, request: 0, toastTimer: null };

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function imageUrl(anime) { return anime.images?.webp?.large_image_url || anime.images?.jpg?.large_image_url || ''; }
function normalizeKitsu(record, included = []) {
  const attributes = record.attributes || {};
  const poster = attributes.posterImage?.large || attributes.posterImage?.original || attributes.posterImage?.medium || '';
  const genreRefs = record.relationships?.genres?.data || record.relationships?.categories?.data || [];
  const genres = genreRefs.map((ref) => {
    const match = included.find((item) => item.id === ref.id && item.type === ref.type);
    return { name: match?.attributes?.name || match?.attributes?.title || '' };
  }).filter((genre) => genre.name);
  const year = attributes.startDate ? Number(attributes.startDate.slice(0, 4)) : null;
  const rating = Number(attributes.averageRating);
  const statusLabels = { finished: 'Selesai', current: 'Sedang tayang', upcoming: 'Akan tayang', unreleased: 'Belum dirilis', tba: 'Segera' };
  return {
    mal_id: String(record.id), title: attributes.canonicalTitle || attributes.titles?.en || attributes.titles?.en_jp || 'Anime tanpa judul',
    year, type: attributes.subtype || attributes.showType || 'Anime', episodes: attributes.episodeCount || null,
    score: Number.isFinite(rating) ? rating / 10 : null, status: statusLabels[attributes.status] || attributes.status || '',
    synopsis: attributes.synopsis || '', genres, themes: [], studios: [], rating: attributes.ageRatingGuide || attributes.ageRating || '',
    season: '', source: 'Kitsu', images: { webp: { large_image_url: poster } }
  };
}
async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const payload = await response.json();
    return { response, payload };
  } finally { clearTimeout(timer); }
}
function fallbackPoster(title, color) {
  const initial = escapeHtml(title.slice(0, 1).toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 700"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#171720"/></linearGradient></defs><rect width="500" height="700" fill="url(#g)"/><circle cx="390" cy="130" r="170" fill="#fff" opacity=".08"/><path d="M0 520 500 300v400H0" fill="#101018" opacity=".45"/><text x="42" y="390" fill="#fff" opacity=".8" font-family="sans-serif" font-size="220" font-weight="700">${initial}</text><text x="42" y="640" fill="#fff" font-family="sans-serif" font-size="27" font-weight="600">NICKY NIME</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
const fallbackCatalog = [
  { title: 'Frieren: Beyond Journey’s End', year: 2023, type: 'TV', episodes: 28, genres: [{ mal_id: 2, name: 'Adventure' }, { mal_id: 10, name: 'Fantasy' }], synopsis: 'Setelah petualangan besar berakhir, penyihir elf Frieren memulai perjalanan baru untuk memahami manusia dan kenangan yang ia tinggalkan.' },
  { title: 'Fullmetal Alchemist: Brotherhood', year: 2009, type: 'TV', episodes: 64, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 8, name: 'Drama' }], synopsis: 'Edward dan Alphonse Elric mencari Philosopher’s Stone untuk memulihkan tubuh mereka setelah eksperimen alkimia yang gagal.' },
  { title: 'Spy x Family', year: 2022, type: 'TV', episodes: 25, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 4, name: 'Comedy' }], synopsis: 'Seorang mata-mata membentuk keluarga samaran demi sebuah misi, tanpa mengetahui rahasia unik anggota keluarga barunya.' },
  { title: 'Demon Slayer: Kimetsu no Yaiba', year: 2019, type: 'TV', episodes: 26, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 2, name: 'Adventure' }], synopsis: 'Tanjiro memulai perjalanan sebagai pembasmi iblis demi menyelamatkan adiknya dan membalaskan keluarganya.' },
  { title: 'Violet Evergarden', year: 2018, type: 'TV', episodes: 13, genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 22, name: 'Romance' }], synopsis: 'Violet, mantan prajurit, belajar memahami perasaan manusia dengan menuliskan surat untuk orang lain.' },
  { title: 'Jujutsu Kaisen', year: 2020, type: 'TV', episodes: 24, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 10, name: 'Fantasy' }], synopsis: 'Yuji Itadori masuk ke dunia penyihir jujutsu setelah menelan benda terkutuk untuk melindungi teman-temannya.' },
  { title: 'Your Name.', year: 2016, type: 'Movie', episodes: 1, genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 22, name: 'Romance' }], synopsis: 'Dua remaja yang tidak saling mengenal mulai bertukar tubuh dan berusaha menemukan satu sama lain.' },
  { title: 'Haikyu!!', year: 2014, type: 'TV', episodes: 25, genres: [{ mal_id: 4, name: 'Comedy' }, { mal_id: 8, name: 'Drama' }], synopsis: 'Shoyo Hinata bergabung dengan klub voli SMA dan bertekad membawa timnya kembali ke kejuaraan.' },
  { title: 'One Piece', year: 1999, type: 'TV', episodes: 1000, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 2, name: 'Adventure' }], synopsis: 'Monkey D. Luffy berlayar bersama kru Topi Jerami untuk mencari harta karun legendaris dan menjadi Raja Bajak Laut.' },
  { title: 'Death Note', year: 2006, type: 'TV', episodes: 37, genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 24, name: 'Sci-Fi' }], synopsis: 'Light Yagami menemukan buku misterius yang memberinya kuasa atas hidup dan mati, lalu berhadapan dengan detektif bernama L.' },
  { title: 'Naruto: Shippuden', year: 2007, type: 'TV', episodes: 500, genres: [{ mal_id: 1, name: 'Action' }, { mal_id: 2, name: 'Adventure' }], synopsis: 'Naruto kembali ke Desa Daun setelah berlatih dan menghadapi ancaman yang menguji tekadnya menjadi Hokage.' },
  { title: 'Steins;Gate', year: 2011, type: 'TV', episodes: 24, genres: [{ mal_id: 8, name: 'Drama' }, { mal_id: 24, name: 'Sci-Fi' }], synopsis: 'Sekelompok teman menemukan cara mengirim pesan ke masa lalu dan harus menghadapi akibat dari perubahan waktu.' }
].map((anime, index) => ({ ...anime, mal_id: `fallback-${index + 1}`, score: 0, status: 'Data cadangan', images: { webp: { large_image_url: fallbackPoster(anime.title, ['#5b4bc4', '#bd593e', '#328b76', '#c34756', '#4a739d', '#7253a5', '#be6656', '#438c98', '#a37b35', '#516da4', '#a04c42', '#47786b'][index]) } } }));
function getFallbackItems() {
  const query = state.query.toLocaleLowerCase('id-ID');
  return fallbackCatalog.filter((anime) => (!query || anime.title.toLocaleLowerCase('id-ID').includes(query)) && (!state.genre || anime.genres.some((genre) => String(genre.mal_id) === state.genre || genre.name.toLocaleLowerCase('en').replace(/\s+/g, '-') === state.genre)));
}
function showToast(message) { toast.textContent = message; toast.classList.add('show'); clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => toast.classList.remove('show'), 2800); }
function skeletons() { return Array.from({ length: 12 }, () => '<article class="skeleton-card"><div class="skeleton"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></article>').join(''); }
function card(anime) {
  const image = imageUrl(anime);
  return `<article class="anime-card" tabindex="0" role="button" aria-label="Lihat detail ${escapeHtml(anime.title)}" data-id="${anime.mal_id}">
    <div class="poster-wrap"><img src="${escapeHtml(image)}" alt="Poster ${escapeHtml(anime.title)}" loading="lazy"><div class="poster-overlay"></div><span class="score">★ ${anime.score ? Number(anime.score).toFixed(1) : '—'}</span><span class="type-label">${escapeHtml(anime.type || 'Anime')}</span></div>
    <div class="card-info"><h3 class="card-title" title="${escapeHtml(anime.title)}">${escapeHtml(anime.title)}</h3><div class="card-meta"><span>${escapeHtml(anime.year || anime.aired?.prop?.from?.year || 'Tahun tidak diketahui')}</span><span>${escapeHtml(anime.episodes ? `${anime.episodes} eps` : 'Sedang tayang')}</span></div></div>
  </article>`;
}
async function loadAnime({ append = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  const request = ++state.request;
  if (!append) { state.page = 1; grid.innerHTML = skeletons(); }
  else { loadMore.disabled = true; loadMore.innerHTML = 'Memuat...'; }
  countEl.textContent = 'MEMUAT KATALOG';
  const params = new URLSearchParams({ 'page[limit]': '20', 'page[offset]': String((state.page - 1) * 20), sort: '-userCount', include: 'genres' });
  if (state.query) params.set('filter[text]', state.query);
  if (state.genre) params.set('filter[categories]', state.genre);
  try {
    const { response, payload } = await fetchJsonWithTimeout(`https://kitsu.io/api/edge/anime?${params}`);
    if (request !== state.request) return;
    if (!response.ok) throw new Error(`Kitsu API merespons ${response.status}.`);
    const items = (payload.data || []).map((item) => normalizeKitsu(item, payload.included || []));
    state.hasNext = Boolean(payload.links?.next);
    countEl.textContent = payload.meta?.count ? `${Number(payload.meta.count).toLocaleString('id-ID')} JUDUL` : `${items.length} JUDUL`;
    loadMore.hidden = !state.hasNext;
    if (!items.length && !append) {
      grid.innerHTML = `<div class="empty-state"><div class="empty-icon">⌕</div><h3>Belum ketemu</h3><p>Coba kata kunci atau genre lain, ya.</p></div>`;
      loadMore.hidden = true;
    } else {
      if (append) grid.insertAdjacentHTML('beforeend', items.map(card).join(''));
      else grid.innerHTML = items.map(card).join('');
    }
  } catch (error) {
    if (request !== state.request) return;
    if (!append) {
      const items = getFallbackItems();
      state.hasNext = false;
      grid.innerHTML = items.length ? items.map(card).join('') : `<div class="empty-state"><div class="empty-icon">⌕</div><h3>Belum ketemu</h3><p>Daftar cadangan lokal tidak punya judul itu. Coba pencarian lain.</p></div>`;
      countEl.textContent = `${items.length} JUDUL · DATA CADANGAN`;
      subtitleEl.textContent = 'Kitsu belum tersambung; katalog cadangan tetap bisa dicari dan difilter.';
    }
    showToast('Kitsu tidak tersambung. Menampilkan katalog cadangan.');
    loadMore.hidden = true;
  } finally {
    if (request === state.request) { state.loading = false; loadMore.disabled = false; loadMore.innerHTML = 'Muat lebih banyak <span>↓</span>'; }
  }
}function updateHeading() {
  if (state.query) { titleEl.innerHTML = `Hasil pencarian <span class="heading-dot">.</span>`; subtitleEl.textContent = `Menampilkan anime untuk “${state.query}”.`; }
  else if (state.genre) { const label = document.querySelector('.genre-chip.selected')?.textContent || 'Anime'; titleEl.innerHTML = `${escapeHtml(label)} <span class="heading-dot">.</span>`; subtitleEl.textContent = `Jelajahi anime pilihan dari genre ${label}.`; }
  else { titleEl.innerHTML = 'Jelajahi anime <span class="heading-dot">.</span>'; subtitleEl.textContent = 'Judul populer dari katalog Kitsu.'; }
}
searchForm.addEventListener('submit', (event) => { event.preventDefault(); state.query = searchInput.value.trim(); updateHeading(); loadAnime(); document.querySelector('#top').scrollIntoView({ behavior: 'smooth' }); });
document.querySelector('#genre-row').addEventListener('click', (event) => {
  const chip = event.target.closest('.genre-chip'); if (!chip) return;
  document.querySelectorAll('.genre-chip').forEach((item) => item.classList.toggle('selected', item === chip));
  state.genre = chip.dataset.genre; state.query = ''; searchInput.value = ''; updateHeading(); loadAnime();
});
loadMore.addEventListener('click', () => { if (!state.loading && state.hasNext) { state.page += 1; loadAnime({ append: true }); } });
document.querySelector('#refresh-button').addEventListener('click', () => loadAnime());
grid.addEventListener('click', (event) => { const item = event.target.closest('.anime-card'); if (item) openDetail(item.dataset.id); });
grid.addEventListener('keydown', (event) => { if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.anime-card')) { event.preventDefault(); openDetail(event.target.dataset.id); } });
document.querySelector('#dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
async function openDetail(id) {
  detailContent.innerHTML = '<div class="detail-loading" style="padding:80px;text-align:center;color:#aaa">Memuat detail anime...</div>';
  dialog.showModal();
  try {
    let anime = fallbackCatalog.find((item) => String(item.mal_id) === String(id));
    if (!anime) {
      const { response, payload } = await fetchJsonWithTimeout(`https://kitsu.io/api/edge/anime/${encodeURIComponent(id)}?include=genres`);
      if (!response.ok) throw new Error(`Kitsu API merespons ${response.status}.`);
      anime = normalizeKitsu(payload.data, payload.included || []);
    }
    const image = imageUrl(anime);
    const genres = [...(anime.genres || []), ...(anime.themes || [])].slice(0, 8).map((genre) => `<span class="detail-tag">${escapeHtml(genre.name)}</span>`).join('');
    const synopsis = anime.synopsis || 'Sinopsis belum tersedia.';
    const synopsisId = 'detail-synopsis';
    detailContent.innerHTML = `<div class="detail-hero" style="--detail-bg:url('${escapeHtml(image)}')"><img class="detail-poster" src="${escapeHtml(image)}" alt="Poster ${escapeHtml(anime.title)}"><div><div class="detail-kicker">${escapeHtml(anime.type || 'ANIME')} ${anime.year ? `· ${anime.year}` : ''}</div><h2 class="detail-title">${escapeHtml(anime.title)}</h2><div class="detail-tags">${genres}</div></div></div>
      <div class="detail-body"><div class="detail-stats"><div><b>★ ${anime.score ? Number(anime.score).toFixed(2) : '—'}</b><span>Skor komunitas</span></div><div><b>${anime.episodes || '—'}</b><span>Episode</span></div><div><b>${escapeHtml(anime.status || '—')}</b><span>Status</span></div><div><b>${anime.year || '—'}</b><span>Tahun</span></div></div><h3>Sinopsis</h3><p id="${synopsisId}">${escapeHtml(synopsis)}</p>${synopsis.length > 510 ? '<button class="read-more" type="button">Baca selengkapnya</button>' : ''}<div class="detail-extra"><span>Studio: <strong>${escapeHtml((anime.studios || []).map((x) => x.name).join(', ') || 'Belum diketahui')}</strong></span><span>Rating: <strong>${escapeHtml(anime.rating || 'Belum tersedia')}</strong></span><span>Musim: <strong>${escapeHtml([anime.season, anime.year].filter(Boolean).join(' ') || '—')}</strong></span><span>Sumber: <strong>${escapeHtml(anime.source || '—')}</strong></span></div></div>`;
    const readMore = detailContent.querySelector('.read-more');
    if (readMore) readMore.addEventListener('click', () => { const synopsisEl = detailContent.querySelector(`#${synopsisId}`); synopsisEl.textContent = synopsis; readMore.remove(); });
  } catch (error) { detailContent.innerHTML = `<div class="empty-state"><h3>Detail belum bisa dimuat</h3><p>${escapeHtml(error.message)}</p></div>`; }
}
loadAnime();