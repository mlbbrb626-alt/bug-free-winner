/**
 * SekaiDrama - Core Application Logic
 * UI/UX Player Clone - 1080p Locked - Subtitle id-ID Enforced
 * Updated with Hash Routing & Sensekai Player Engine
 */

const CONFIG = {
    BASE_URL: 'https://api.dracinku.site',
    API_KEY: 'KNZA-PSQ5-9XLK-P6KJ',
    PLATFORM: 'freereels',
    LANG: 'id'
};

let currentPageInfo = null;
let isFetchingMore = false;

// ==========================================
// STATE PLAYER GLOBAL
// ==========================================
let currentSeriesData = null;
let currentEpIndex = 0;
let currentQuality = 'h264';
let nativeHls = null;
let currentSubBlobUrl = '';
let uiTimeout = null;
let subtitlePollInterval = null; // Tambahan untuk sistem Sensekai

// ==========================================
// FUNGSI FETCH API
// ==========================================
async function apiRequest(endpoint, method = 'GET', body = null) {
    const url = `${CONFIG.BASE_URL}/${CONFIG.PLATFORM}${endpoint}`;
    const options = { method, headers: { 'X-API-Key': CONFIG.API_KEY, 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    try {
        const response = await fetch(url, options);
        const result = await response.json();
        if (!result.success) return null;
        return result.data;
    } catch (err) { return null; }
}

// ==========================================
// PEMICU NAVIGASI (MENGUBAH URL)
// ==========================================
function loadHome() {
    window.location.hash = '#/home';
}

function loadDetail(id) {
    window.location.hash = `#/detail/${id}`;
}

function startStreaming(id) {
    window.location.hash = `#/player/${id}`;
}

// ==========================================
// EKSEKUSI HALAMAN (DIPANGGIL OLEH ROUTER)
// ==========================================
async function executeHomeRoute() {
    showView('home');
    if (document.getElementById('category-bar').childElementCount === 0) {
        document.getElementById('searchInput').value = '';
        const tabs = await apiRequest(`/tablist?lang=${CONFIG.LANG}`);
        if (!tabs) return;
        renderCategoryButtons(tabs);
        if (tabs.length > 0) loadCategory(tabs[0].tab_key, tabs[0].position_index, tabs[0].type);
    }
}

async function executeDetailRoute(id) {
    showView('detail');
    const container = document.getElementById('detail-content');
    container.innerHTML = '<div class="text-center py-20 animate-pulse text-gray-500">Memuat Info Drama...</div>';
    const detail = await apiRequest(`/series/${id}?lang=${CONFIG.LANG}`);
    if (!detail || !detail.book) {
        container.innerHTML = '<div class="text-center py-20 text-red-500">Gagal memuat detail.</div>';
        return;
    }
    const series = detail.book;
    container.innerHTML = `
        <div class="w-3/4 mx-auto mb-6 shadow-[0_10px_30px_rgba(236,72,153,0.15)] rounded-xl overflow-hidden">
            <img src="${series.cover}" class="w-full h-auto object-cover">
        </div>
        <h1 class="text-xl md:text-2xl font-extrabold text-pink-500 mb-2 leading-tight">${series.name}</h1>
        <p class="text-xs text-gray-400 mb-6 flex items-center">
            <span class="mr-2">▶</span> Total ${series.chapterCount} Episode
        </p>
        <div class="bg-[#1a1622] rounded-xl p-5 mb-8 border border-white/5">
            <h4 class="text-sm font-bold text-gray-100 mb-2">Sinopsis</h4>
            <p class="text-[13px] text-gray-400 leading-relaxed text-justify">
                ${series.introduction || "Tidak ada sinopsis tersedia."}
            </p>
        </div>
        <button onclick="startStreaming('${id}')" class="w-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-bold py-3.5 rounded-full flex justify-center items-center shadow-lg shadow-pink-500/30 hover:scale-[1.02] transition-transform">
            <svg class="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"></path></svg>
            Mulai Menonton
        </button>
    `;
}

async function executePlayerRoute(id) {
    showView('player');
    const detail = await apiRequest(`/series/${id}?lang=${CONFIG.LANG}&quality=1080`);
    if (!detail || !detail.chapters || detail.chapters.length === 0) {
        alert("Maaf, link episode belum tersedia.");
        stopVideo();
        return;
    }

    currentSeriesData = detail;
    currentEpIndex = 0;
    currentQuality = 'h264';

    document.getElementById('player-title').innerText = currentSeriesData.book.name;
    document.getElementById('eps-total-badge').innerText = `Total ${currentSeriesData.chapters.length}`;

    renderEpsSidebar();
    playEpisode(currentEpIndex);
    setupAutoHideUI();
}

// ==========================================
// LOGIKA TAMPILAN BERANDA & PENCARIAN
// ==========================================
function renderCategoryButtons(tabs) {
    const bar = document.getElementById('category-bar');
    bar.innerHTML = '';
    tabs.forEach((tab, index) => {
        const btn = document.createElement('button');
        btn.className = `category-btn whitespace-nowrap px-4 py-1.5 rounded-full text-[11px] font-bold transition-all ${index === 0 ? 'bg-pink-500 text-white' : 'bg-white/10 text-gray-300 hover:bg-white/20'}`;
        btn.innerText = tab.name;
        btn.onclick = () => {
            document.querySelectorAll('.category-btn').forEach(c => {
                c.classList.remove('bg-pink-500', 'text-white');
                c.classList.add('bg-white/10', 'text-gray-300');
            });
            btn.classList.remove('bg-white/10', 'text-gray-300');
            btn.classList.add('bg-pink-500', 'text-white');
            loadCategory(tab.tab_key, tab.position_index, tab.type);
        };
        bar.appendChild(btn);
    });
}

async function loadCategory(tabKey, positionIndex, type) {
    const grid = document.getElementById('katalog-grid');
    grid.innerHTML = '<div class="col-span-full text-center py-10 animate-pulse text-gray-400 text-sm">Menarik Data Kategori...</div>';
    const content = await apiRequest(`/tabdata?lang=${CONFIG.LANG}`, 'POST', { key: tabKey, positionIndex: positionIndex, type: type });
    currentPageInfo = content?.page_info;
    renderGrid(content?.book?.list, true);
}

async function executeSearch() {
    const keyword = document.getElementById('searchInput').value.trim();
    if (!keyword) return;

    if (window.location.hash !== '#/home') window.location.hash = '#/home';
    showView('home');

    document.querySelectorAll('.category-btn').forEach(c => {
        c.classList.remove('bg-pink-500', 'text-white');
        c.classList.add('bg-white/10', 'text-gray-300');
    });
    const grid = document.getElementById('katalog-grid');
    grid.innerHTML = `<div class="col-span-full text-center py-10 animate-pulse text-pink-500 text-sm font-bold">Mencari "${keyword}"...</div>`;
    const result = await apiRequest(`/search?lang=${CONFIG.LANG}`, 'POST', { keyword: keyword });
    renderGrid(result?.book, true);
}

function renderGrid(dataArray, isReset = false) {
    const grid = document.getElementById('katalog-grid');
    if (isReset) grid.innerHTML = '';
    if (!dataArray || dataArray.length === 0) {
        if (isReset) grid.innerHTML = '<div class="col-span-full text-center py-10 text-gray-500 text-sm">Tidak ada drama yang ditemukan.</div>';
        return;
    }
    const tempDiv = document.createElement('div');
    dataArray.forEach(item => {
        const card = `
            <div class="flex flex-col cursor-pointer group" onclick="loadDetail('${item.id}')">
                <div class="relative aspect-[2/3] rounded-lg overflow-hidden mb-2 bg-[#1a1622]">
                    <img src="${item.cover}" alt="${item.name}" class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy">
                    <div class="absolute bottom-1 left-1 flex items-center text-[9px] bg-black/60 px-1.5 py-0.5 rounded text-gray-200 backdrop-blur-sm">
                        <span class="mr-1 text-pink-500">▶</span> ${item.chapterCount || '?'} Ep
                    </div>
                </div>
                <h3 class="text-[11px] font-medium leading-tight text-gray-100 line-clamp-2">${item.name}</h3>
            </div>
        `;
        tempDiv.innerHTML += card;
    });
    while (tempDiv.firstChild) grid.appendChild(tempDiv.firstChild);
}

async function loadMore() {
    if (!currentPageInfo || !currentPageInfo.has_more || isFetchingMore) return;
    isFetchingMore = true;
    const grid = document.getElementById('katalog-grid');
    grid.insertAdjacentHTML('beforeend', `<div id="loading-more" class="col-span-full text-center py-4 animate-pulse text-pink-500 text-xs">Memuat lebih banyak...</div>`);
    const content = await apiRequest(`/tabfeed?lang=${CONFIG.LANG}`, 'POST', { page_info: currentPageInfo });
    document.getElementById('loading-more')?.remove();
    if (content) {
        currentPageInfo = content.page_info;
        renderGrid(content.book, false);
    }
    isFetchingMore = false;
}

// ==========================================
// NATIVE VIDEO PLAYER SYSTEM (SENSEKAI ENGINE)
// ==========================================
function renderEpsSidebar() {
    const grid = document.getElementById('eps-grid');
    grid.innerHTML = '';
    currentSeriesData.chapters.forEach((ep, idx) => {
        const btn = document.createElement('button');
        btn.id = `eps-btn-${idx}`;
        btn.className = "aspect-square flex items-center justify-center rounded-lg text-sm font-medium transition-all bg-white/5 text-white/70 hover:bg-white/10 hover:text-white";
        btn.innerText = idx + 1;
        btn.onclick = () => {
            toggleEpsList();
            changeEpisodeTo(idx);
        };
        grid.appendChild(btn);
    });
}

function updateEpsSidebarActive() {
    for (let i = 0; i < currentSeriesData.chapters.length; i++) {
        const btn = document.getElementById(`eps-btn-${i}`);
        if (btn) btn.className = "aspect-square flex items-center justify-center rounded-lg text-sm font-medium transition-all bg-white/5 text-white/70 hover:bg-white/10 hover:text-white";
    }
    const activeBtn = document.getElementById(`eps-btn-${currentEpIndex}`);
    if (activeBtn) activeBtn.className = "aspect-square flex items-center justify-center rounded-lg text-sm font-medium transition-all bg-pink-500 text-white shadow-lg shadow-pink-500/20";
}

function setQuality(q) {
    if (currentQuality === q) return;
    currentQuality = q;

    document.getElementById('btn-h264').className = q === 'h264' ? "text-[10px] px-2 py-1 rounded-md transition-all font-medium bg-pink-500 text-white" : "text-[10px] px-2 py-1 rounded-md transition-all font-medium text-white/70 hover:text-white";
    document.getElementById('btn-h265').className = q === 'h265' ? "text-[10px] px-2 py-1 rounded-md transition-all font-medium bg-pink-500 text-white" : "text-[10px] px-2 py-1 rounded-md transition-all font-medium text-white/70 hover:text-white";

    playEpisode(currentEpIndex);
}

function changeEpisode(direction) {
    const newIdx = currentEpIndex + direction;
    if (newIdx >= 0 && newIdx < currentSeriesData.chapters.length) {
        changeEpisodeTo(newIdx);
    }
}

function changeEpisodeTo(idx) {
    currentEpIndex = idx;
    playEpisode(idx);
}

// FUNGSI INI TELAH DIUPDATE DENGAN LOGIKA SENSEKAI
async function playEpisode(index) {
    const video = document.getElementById('nativeVideoPlayer');
    const epData = currentSeriesData.chapters[index];
    const totalEps = currentSeriesData.chapters.length;

    // 1. Update UI Text & Buttons
    const epDisplayNum = index + 1;
    document.getElementById('player-ep-text').innerText = `Episode ${epDisplayNum}`;
    document.getElementById('player-ep-counter').innerText = `Ep ${epDisplayNum} / ${totalEps}`;

    document.getElementById('btn-prev-ep').disabled = (index === 0);
    document.getElementById('btn-next-ep').disabled = (index === totalEps - 1);
    updateEpsSidebarActive();

    // 2. Tentukan URL Video (H264 vs H265)
    let videoUrl = epData.videoPath;
    if (currentQuality === 'h265' && epData.external_audio_h265_m3u8) {
        videoUrl = epData.external_audio_h265_m3u8;
    } else if (currentQuality === 'h264' && epData.external_audio_h264_m3u8) {
        videoUrl = epData.external_audio_h264_m3u8;
    }

    // 3. Bersihkan State Video Lama
    if (subtitlePollInterval) clearInterval(subtitlePollInterval);
    if (currentSubBlobUrl) {
        URL.revokeObjectURL(currentSubBlobUrl);
        currentSubBlobUrl = '';
    }
    const existingTracks = video.querySelectorAll('track');
    existingTracks.forEach(t => t.remove());
    if (nativeHls) {
        nativeHls.destroy();
        nativeHls = null;
    }

    // 4. Cari & Siapkan URL Subtitle Bahasa Indonesia
    let indoSubUrl = '';
    if (epData.subtitle && epData.subtitle.length > 0) {
        const searchIndo = epData.subtitle.find(item =>
            item.language.includes('id') || item.language === 'ind' || (item.display_name && item.display_name.toLowerCase().includes('indo'))
        );
        if (searchIndo && searchIndo.subtitle) indoSubUrl = searchIndo.subtitle;
    }

    const btnDlSub = document.getElementById('btn-dl-sub');
    if (!indoSubUrl) {
        btnDlSub.classList.add('hide');
    }

    // --- FUNGSI INJEKSI SUBTITLE ALA SENSEKAI ---
    const injectTrackAndEnforce = async () => {
        if (!indoSubUrl) return;

        // Jika Blob belum dibuat, fetch dulu
        if (!currentSubBlobUrl) {
            try {
                const subResponse = await fetch(indoSubUrl);
                const subText = await subResponse.text();
                const finalSubType = subText.includes('WEBVTT') ? 'vtt' : 'srt';

                let parsedText = subText;
                if (finalSubType === 'srt') { parsedText = "WEBVTT\n\n" + subText.replace(/,/g, '.'); }

                const blob = new Blob([parsedText], { type: 'text/vtt;charset=utf-8' });
                currentSubBlobUrl = URL.createObjectURL(blob);

                btnDlSub.classList.remove('hide');
                btnDlSub.onclick = () => window.open(indoSubUrl, '_blank');
            } catch (e) {
                console.error("Gagal fetch subtitle:", e);
                return;
            }
        }

        // Cek apakah track sudah ada, jika belum masukkan
        const tracks = Array.from(video.getElementsByTagName('track'));
        const existing = tracks.find(t => t.label === 'Indonesia' && t.srclang === 'id');

        if (!existing) {
            const track = document.createElement('track');
            track.kind = 'subtitles';
            track.label = 'Indonesia';
            track.srclang = 'id';
            track.default = true;
            track.src = currentSubBlobUrl;

            track.onload = () => {
                if (track.track) track.track.mode = 'showing';
            };

            video.appendChild(track);
        }

        // Paksa Muncul (Enforce Visibility)
        const textTracks = Array.from(video.textTracks);
        const indo = textTracks.find(t => t.label === 'Indonesia' || t.language === 'id');
        if (indo && indo.mode !== 'showing') {
            indo.mode = 'showing';
        }
    };

    // 5. Inisialisasi HLS ala Sensekai (Optimal untuk Buffering)
    if (Hls.isSupported() && videoUrl.includes('.m3u8')) {
        nativeHls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            maxBufferLength: 10,       // Hanya buffer 10 detik ke depan (hemat kuota/RAM)
            maxMaxBufferLength: 20,
            backBufferLength: 10,
            xhrSetup: function (xhr) {
                xhr.withCredentials = false;
            },
            manifestLoadingRetryDelay: 2000,
            manifestLoadingMaxRetry: 3,
            fragLoadingRetryDelay: 2000,
            fragLoadingMaxRetry: 3,
            levelLoadingMaxRetry: 3,
        });

        nativeHls.loadSource(videoUrl);
        nativeHls.attachMedia(video);

        nativeHls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
            // 1. Cari Index Resolusi 1080p
            let targetLevel = -1;
            for (let i = 0; i < data.levels.length; i++) {
                if (data.levels[i].height >= 1080) {
                    targetLevel = i;
                    break;
                }
            }

            // 2. Jika 1080p ketemu, ambil URL spesifiknya untuk tombol Download
            const btnDlVideo = document.getElementById('btn-dl-video');
            if (targetLevel !== -1) {
                // Set level video player ke 1080p
                nativeHls.currentLevel = targetLevel;
                nativeHls.loadLevel = targetLevel;

                // Ambil URL murni 1080p tanpa resolusi lain
                const specific1080pUrl = data.levels[targetLevel].url;

                btnDlVideo.classList.remove('hide');
                btnDlVideo.onclick = () => {
                    // Buka URL ini, 1DM+ akan menangkapnya sebagai file HLS tunggal
                    window.open(specific1080pUrl, '_blank');
                };
            } else {
                // Sembunyikan jika tidak ada 1080p
                btnDlVideo.classList.add('hide');
            }

            // 3. Injeksi subtitle dan mainkan video
            injectTrackAndEnforce();
            video.play().catch(() => console.log('Autoplay dicegah browser'));
        });

        nativeHls.on(Hls.Events.LEVEL_SWITCHED, () => {
            // Pastikan subtitle tetap nyala saat kualitas pindah otomatis
            injectTrackAndEnforce();
        });

        nativeHls.on(Hls.Events.ERROR, (event, data) => {
            if (data.fatal) {
                console.log("HLS Fatal Error:", data.type);
                // Jika error fatal, hancurkan player untuk mencegah memori bocor
                nativeHls.destroy();
            }
        });

    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Fallback untuk Safari (iOS)
        video.src = videoUrl;
        video.play().catch(() => { });
        injectTrackAndEnforce();
    } else {
        // Fallback untuk MP4 langsung
        video.src = videoUrl;
        video.play().catch(() => { });
        injectTrackAndEnforce();
    }

    // 6. Polling Subtitle (Race fix ala Sensekai)
    // Memastikan subtitle benar-benar muncul di 2 detik pertama pemutaran
    let retries = 0;
    subtitlePollInterval = setInterval(() => {
        injectTrackAndEnforce();
        retries++;
        if (retries > 10) clearInterval(subtitlePollInterval); // Berhenti mengecek setelah ~2 detik
    }, 200);

    // Event listeners tambahan untuk menjaga subtitle
    video.addEventListener('loadeddata', injectTrackAndEnforce);
    video.addEventListener('playing', injectTrackAndEnforce);
    video.addEventListener('seeked', injectTrackAndEnforce);

    // 7. Auto Next Episode saat video tamat
    video.onended = () => {
        if (currentEpIndex < currentSeriesData.chapters.length - 1) {
            changeEpisode(1);
        }
    };
}

function stopVideo() {
    const video = document.getElementById('nativeVideoPlayer');
    video.pause();
    video.src = '';

    if (subtitlePollInterval) clearInterval(subtitlePollInterval);
    if (nativeHls) {
        nativeHls.destroy();
        nativeHls = null;
    }
    if (currentSubBlobUrl) {
        URL.revokeObjectURL(currentSubBlobUrl);
        currentSubBlobUrl = '';
    }

    window.history.back();
}

// ==========================================
// UI PLAYER BEHAVIOR
// ==========================================
function setupAutoHideUI() {
    const container = document.getElementById('video-container');
    const header = document.getElementById('player-header');
    const controls = document.getElementById('player-controls');

    const showUI = () => {
        header.style.opacity = '1';
        controls.style.opacity = '1';
        clearTimeout(uiTimeout);
        uiTimeout = setTimeout(() => {
            const video = document.getElementById('nativeVideoPlayer');
            if (!video.paused) {
                header.style.opacity = '0';
                controls.style.opacity = '0';
            }
        }, 3000);
    };

    container.addEventListener('mousemove', showUI);
    container.addEventListener('touchstart', showUI);
    container.addEventListener('click', showUI);

    document.getElementById('nativeVideoPlayer').addEventListener('pause', () => {
        header.style.opacity = '1';
        controls.style.opacity = '1';
        clearTimeout(uiTimeout);
    });
}

function toggleEpsList() {
    const overlay = document.getElementById('eps-sidebar-overlay');
    const sidebar = document.getElementById('eps-sidebar');

    if (overlay.classList.contains('hide')) {
        overlay.classList.remove('hide');
        sidebar.classList.remove('translate-x-full');
        sidebar.classList.add('translate-x-0');
    } else {
        overlay.classList.add('hide');
        sidebar.classList.remove('translate-x-0');
        sidebar.classList.add('translate-x-full');
    }
}

// ==========================================
// UTILITAS TAMPILAN
// ==========================================
function showView(viewName) {
    document.getElementById('view-home').classList.add('hide');
    document.getElementById('view-detail').classList.add('hide');
    document.getElementById('view-player').classList.add('hide');

    document.getElementById(`view-${viewName}`).classList.remove('hide');

    if (viewName === 'player') {
        document.getElementById('main-header').classList.add('hide');
    } else {
        document.getElementById('main-header').classList.remove('hide');
    }
    window.scrollTo(0, 0);
}

// ==========================================
// SISTEM ROUTER & INITIALIZATION
// ==========================================
function router() {
    const hash = window.location.hash || '#/home';
    const parts = hash.replace('#/', '').split('/');

    const route = parts[0];
    const id = parts[1];

    if (route === 'home') {
        executeHomeRoute();
    } else if (route === 'detail' && id) {
        executeDetailRoute(id);
    } else if (route === 'player' && id) {
        executePlayerRoute(id);
    } else {
        window.location.hash = '#/home';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('searchInput').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') executeSearch();
    });

    window.addEventListener('scroll', () => {
        if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 100) {
            if (!document.getElementById('view-home').classList.contains('hide')) loadMore();
        }
    });

    window.addEventListener('hashchange', router);
    router();
});