const reveals = document.querySelectorAll('.reveal');
const themeButton = document.getElementById('shuffleTheme');
const themes = ['theme-crimson', 'theme-onyx', 'theme-ruby'];
let themeIndex = 0;

if (reveals.length > 0) {
	const observer = new IntersectionObserver((entries) => {
		entries.forEach((entry) => {
			if (entry.isIntersecting) {
				entry.target.classList.add('visible');
				observer.unobserve(entry.target);
			}
		});
	}, {
		threshold: 0.18,
	});

	reveals.forEach((section) => observer.observe(section));
}

window.addEventListener('mousemove', (event) => {
	const x = (event.clientX / window.innerWidth) * 100;
	const y = (event.clientY / window.innerHeight) * 100;
	document.documentElement.style.setProperty('--cursor-x', `${x}%`);
	document.documentElement.style.setProperty('--cursor-y', `${y}%`);
});

if (themeButton) {
	themeButton.addEventListener('click', () => {
		document.body.classList.remove(...themes);
		themeIndex = (themeIndex + 1) % themes.length;
		document.body.classList.add(themes[themeIndex]);
	});
}

document.querySelectorAll('a[href^="#"]').forEach((link) => {
	link.addEventListener('click', (event) => {
		const target = document.querySelector(link.getAttribute('href'));
		if (!target) return;
		event.preventDefault();
		target.scrollIntoView({ behavior: 'smooth', block: 'start' });
	});
});

// Navigation click sound: plays a short beep when user clicks nav links
let _arirangAudioCtx = null;
const _initArirangAudio = () => {
	if (_arirangAudioCtx) return;
	try { _arirangAudioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { _arirangAudioCtx = null; }
};
const playNavClick = () => {
	try {
		_initArirangAudio();
		if (!_arirangAudioCtx) return;
		const ctx = _arirangAudioCtx;
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.type = 'sine';
		o.frequency.value = 1000 + Math.random() * 300;
		g.gain.value = 0.0001;
		o.connect(g);
		g.connect(ctx.destination);
		const now = ctx.currentTime;
		g.gain.setValueAtTime(0.0001, now);
		g.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
		g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
		o.start(now);
		o.stop(now + 0.07);
	} catch (e) { /* ignore */ }
};

document.querySelectorAll('nav a, .page-tabs a').forEach((a) => {
	a.addEventListener('click', (ev) => {
		// allow modified clicks to behave normally
		if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return;
		const href = a.getAttribute('href');
		if (!href || href.startsWith('#') || a.target === '_blank' || href.startsWith('mailto:')) return;
		ev.preventDefault();
		playNavClick();
		setTimeout(() => { window.location.href = href; }, 120);
	});
});

const newsletterForm = document.getElementById('newsletter-form');
if (newsletterForm) {
	const emailInput = document.getElementById('join-email');
	const survey = document.getElementById('join-survey');
	const favoriteInput = document.getElementById('favorite');
	const feedback = newsletterForm.querySelector('.newsletter-feedback');

	const showSurvey = () => {
		if (!survey) return;
		survey.setAttribute('aria-hidden', 'false');
		survey.classList.add('visible');
	};

	// Reveal the survey when the user focuses or types their email (or clicks name)
	['focus', 'input', 'click'].forEach((ev) => {
		emailInput && emailInput.addEventListener(ev, showSurvey);
		document.getElementById('join-name') && document.getElementById('join-name').addEventListener(ev, showSurvey);
	});

	newsletterForm.addEventListener('submit', (event) => {
		event.preventDefault();
		const button = event.currentTarget.querySelector('button');
		const original = button.textContent;

		const name = (document.getElementById('join-name') || {}).value || '';
		const email = (emailInput || {}).value || '';
		const favorite = (favoriteInput || {}).value || '';
		const mood = (document.getElementById('mood') || {}).value || '';
		const ratingEl = document.querySelector('input[name="rating"]:checked');
		const rating = ratingEl ? parseInt(ratingEl.value, 10) : null;

		// Basic email validation if provided
		// Require favorite song
		if (!favorite || !favorite.trim()) {
			feedback.textContent = 'Llena el formulario por favor.';
			feedback.style.color = 'var(--accent-error, #ff6b6b)';
			const favEl = document.getElementById('favorite');
			if (favEl) favEl.focus();
			return;
		}

		if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			feedback.textContent = 'Introduce un correo válido o déjalo vacío.';
			feedback.style.color = 'var(--accent-error, #ff6b6b)';
			return;
		}

		// Visual feedback
		button.textContent = 'Gracias!';
		feedback.style.color = '';
		feedback.textContent = `Gracias${name ? ', ' + name : ''}! Votaste: "${favorite || '—'}" ${rating ? '— ' + rating + '★' : ''}`;

		// Here we could POST to a server or save to localStorage
		try {
			const existing = JSON.parse(localStorage.getItem('arirang_votes') || '[]');
			existing.push({ name, email, favorite, rating, mood, time: Date.now() });
			localStorage.setItem('arirang_votes', JSON.stringify(existing));
		} catch (e) { console.warn('No se pudo guardar en localStorage', e); }

		setTimeout(() => {
			button.textContent = original;
			newsletterForm.reset();
			if (survey) {
				survey.classList.remove('visible');
				survey.setAttribute('aria-hidden', 'true');
			}
		}, 2000);
	});
}

// Background audio control on site (supports direct audio URLs or YouTube links)
(() => {
	let audio = document.getElementById('bg-audio');
	const input = document.getElementById('bg-url');
	const loadBtn = document.getElementById('bg-load');
	const toggleBtn = document.getElementById('bg-toggle');

	const isYouTube = (url) => {
		if (!url) return false;
		return /youtube\.com\/watch|youtu\.be\//i.test(url);
	};

	const extractYouTubeId = (url) => {
		if (!url) return null;
		const m = url.match(/(?:v=|\/)([0-9A-Za-z_-]{11})/);
		return m ? m[1] : null;
	};

	const ensureYouTubeAPI = (cb) => {
		if (window.YT && window.YT.Player) return cb();
		window._arirang_yt_callbacks = window._arirang_yt_callbacks || [];
		window._arirang_yt_callbacks.push(cb);
		if (window._arirang_yt_loading) return;
		window._arirang_yt_loading = true;
		const tag = document.createElement('script');
		tag.src = 'https://www.youtube.com/iframe_api';
		document.head.appendChild(tag);
		window.onYouTubeIframeAPIReady = function () {
			(window._arirang_yt_callbacks || []).forEach((fn) => { try { fn(); } catch (e) {} });
			window._arirang_yt_callbacks = [];
		};
	};

	const saved = localStorage.getItem('arirang_bg_audio');
	if (saved) {
		if (input) input.value = saved;
		if (isYouTube(saved)) {
			const vid = extractYouTubeId(saved);
			if (vid) {
				let div = document.getElementById('bg-yt-player');
				if (!div) {
					div = document.createElement('div');
					div.id = 'bg-yt-player';
					div.style.display = 'none';
					document.body.appendChild(div);
				}
				ensureYouTubeAPI(() => {
					try {
							const player = new YT.Player('bg-yt-player', {
								height: '0', width: '0',
								videoId: vid,
								playerVars: { autoplay: 1, controls: 0, loop: 1, playlist: vid, modestbranding: 1, rel: 0 },
									events: {
										onReady: (e) => {
											try {
												// try unmuted play first
												try { e.target.unMute(); e.target.playVideo(); } catch (err) {}
												// if autoplay blocked, mute and play; user gesture will unmute later
												setTimeout(() => {
													try { e.target.pauseVideo(); e.target.mute(); e.target.playVideo(); } catch (err) {}
												}, 200);
											} catch (err) {}
											const resume = () => { try { e.target.unMute(); e.target.playVideo(); } catch (err) {}; window.removeEventListener('click', resume); window.removeEventListener('keydown', resume); };
											window.addEventListener('click', resume, { once: true });
											window.addEventListener('keydown', resume, { once: true });
										}
									}
							});
					} catch (e) { console.warn('YT bg player failed', e); }
				});
			}
		} else {
			// ensure there's an audio element even on pages without it
			if (!audio) {
				audio = document.createElement('audio');
				audio.id = 'bg-audio';
				audio.preload = 'none';
				audio.style.display = 'none';
				document.body.appendChild(audio);
			}
				audio.src = saved;
				audio.loop = true;
				// try to autoplay unmuted; if blocked, fallback to muted autoplay and resume on user gesture
				try {
					audio.muted = false;
					audio.play().catch(() => {
						try { audio.muted = true; audio.play().catch(() => {}); } catch (e) {}
						const resume = () => { try { audio.muted = false; audio.play().catch(() => {}); } catch (e) {} window.removeEventListener('click', resume); window.removeEventListener('keydown', resume); };
						window.addEventListener('click', resume, { once: true });
						window.addEventListener('keydown', resume, { once: true });
					});
				} catch (e) {
					try { audio.muted = true; audio.play().catch(() => {}); } catch (err) {}
				}
		}
	}

	const updateToggle = () => {
		if (!toggleBtn) return;
		if (audio) toggleBtn.textContent = audio.paused ? 'Play' : 'Pause';
		else toggleBtn.textContent = 'Play';
	};

	if (loadBtn) {
		loadBtn.addEventListener('click', () => {
			const url = input && input.value && input.value.trim();
			if (!url) {
				alert('Pega una URL válida de audio (.mp3/.ogg) o un enlace de YouTube');
				return;
			}
			localStorage.setItem('arirang_bg_audio', url);
			if (isYouTube(url)) {
				const vid = extractYouTubeId(url);
				if (!vid) { alert('No se pudo extraer el ID de YouTube.'); return; }
				let div = document.getElementById('bg-yt-player');
				if (!div) { div = document.createElement('div'); div.id = 'bg-yt-player'; div.style.display = 'none'; document.body.appendChild(div); }
				ensureYouTubeAPI(() => {
					try {
						const player = new YT.Player('bg-yt-player', {
							height: '0', width: '0',
							videoId: vid,
							playerVars: { autoplay: 1, controls: 0, loop: 1, playlist: vid, modestbranding: 1, rel: 0 },
							events: {
										onReady: (e) => { try { e.target.mute(); if (e.target.setVolume) try { e.target.setVolume(0); } catch (err){}; e.target.playVideo(); } catch (err) {}; }
							}
						});
					} catch (e) { console.warn('YT bg player failed', e); }
				});
			} else {
					if (!audio) {
						audio = document.createElement('audio');
						audio.id = 'bg-audio';
						audio.preload = 'none';
						audio.style.display = 'none';
						document.body.appendChild(audio);
					}
							audio.src = url;
							audio.loop = true;
							// try to autoplay unmuted; if blocked, fallback to muted autoplay
							try {
								audio.muted = false;
								audio.play().catch(() => {
									try { audio.muted = true; audio.play().catch(() => {}); } catch (e) {}
								});
							} catch (e) {
								try { audio.muted = true; audio.play().catch(() => {}); } catch (err) {}
							}
			}
			updateToggle();
		});
	}

	if (toggleBtn) {
		toggleBtn.addEventListener('click', () => {
			if (audio && audio.src) {
				if (audio.paused) audio.play().catch(() => {});
				else audio.pause();
				updateToggle();
				return;
			}
			// try to control hidden YouTube player
			const ytFrame = document.getElementById('bg-yt-player');
			if (ytFrame && window.YT && window.YT.get) {
				try {
					const player = YT.get('bg-yt-player');
					if (player) {
						try {
							const isMuted = typeof player.isMuted === 'function' ? player.isMuted() : true;
							if (isMuted) { player.unMute(); player.playVideo(); }
							else { player.mute(); player.pauseVideo(); }
						} catch (e) { console.warn(e); }
					}
				} catch (e) { console.warn(e); }
			} else {
				// no source loaded
				// silent fail or notify
			}
		});
	}

	if (audio) {
		audio.addEventListener('play', updateToggle);
		audio.addEventListener('pause', updateToggle);
	}
})();

// Falling sparkles (nevada) on home page
(() => {
	const container = document.getElementById('snow');
	if (!container) return;

	const flakes = 30;
	for (let i = 0; i < flakes; i++) {
		const el = document.createElement('span');
		el.className = 'flake';
		// Use a small star character for sparkles
		el.textContent = '✦';
		const left = Math.random() * 100;
		const size = 8 + Math.random() * 18; // 8px - 26px
		const duration = 6 + Math.random() * 12; // 6s - 18s
		const delay = Math.random() * -12; // start at random negative delay
		const opacity = 0.6 + Math.random() * 0.6;
		el.style.left = left + 'vw';
		el.style.fontSize = size + 'px';
		el.style.opacity = opacity;
		el.style.animationDuration = duration + 's';
		el.style.animationDelay = delay + 's';
		// slight horizontal sway using CSS variable
		const sway = (Math.random() * 40 - 20) + 'px';
		el.style.setProperty('--sway', sway);
		container.appendChild(el);
	}
})();

document.querySelectorAll('.official-btn').forEach((button) => {
	button.addEventListener('mousemove', (event) => {
		const rect = button.getBoundingClientRect();
		const x = ((event.clientX - rect.left) / rect.width) * 100;
		const y = ((event.clientY - rect.top) / rect.height) * 100;
		button.style.setProperty('--spot-x', `${x}%`);
		button.style.setProperty('--spot-y', `${y}%`);
	});
});

// ---- YouTube hover play/pause ----
const ytElement = document.getElementById('yt-player');

if (ytElement && !('ontouchstart' in window)) {
	if (typeof YT === 'undefined' || typeof YT.Player === 'undefined') {
		const tag = document.createElement('script');
		tag.src = 'https://www.youtube.com/iframe_api';
		document.head.appendChild(tag);
	}

	let ytPlayer;

	window.onYouTubeIframeAPIReady = function () {
		try {
			ytPlayer = new YT.Player('yt-player', {
				playerVars: { rel: 0, modestbranding: 1 },
				events: {
					onReady: function () {
						const embed = document.querySelector('.video-embed');
						if (!embed) return;
						embed.addEventListener('mouseenter', () => {
							if (!ytPlayer) return;
							try { ytPlayer.mute(); } catch (e) {}
							try { ytPlayer.playVideo(); } catch (e) {}
						});
						embed.addEventListener('mouseleave', () => {
							if (!ytPlayer) return;
							try { ytPlayer.pauseVideo(); } catch (e) {}
						});
					}
				}
			});
		} catch (err) {
			console.warn('YT Player init failed', err);
		}
	};
}
