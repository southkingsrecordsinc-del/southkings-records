'use strict';

const button = document.querySelector('.menu-btn');
const nav = document.querySelector('.nav');

function closeMenu() {
  nav?.classList.remove('open');
  button?.setAttribute('aria-expanded', 'false');
  button?.setAttribute('aria-label', 'Open menu');
}
button?.addEventListener('click', () => {
  const open = nav?.classList.toggle('open');
  button.setAttribute('aria-expanded', String(Boolean(open)));
  button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
nav?.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav?.classList.contains('open')) {
    closeMenu();
    button?.focus();
  }
});

// Calendar dates are compared in US Central time, the label's local timezone.
function todayISO(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const part = name => parts.find(item => item.type === name).value;
  return part('year') + '-' + part('month') + '-' + part('day');
}
function dateLabel(value) {
  return value ? new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
  }).format(new Date(value + 'T12:00:00Z')) : '';
}
function releaseGroups(releases, today) {
  const dated = releases.filter(r => r.releaseDate);
  const released = dated.filter(r => r.releaseDate <= today)
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  // Previously released legacy titles with no known date are kept in the
  // catalogue without inventing a date.
  const legacy = releases.filter(r => !r.releaseDate && r.alreadyReleased === true);
  const upcoming = dated.filter(r => r.releaseDate > today)
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  return { released: [...released, ...legacy], upcoming };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function coverImage(release, eager = false) {
  const img = el('img');
  img.src = release.cover;
  img.alt = release.title + ' by ' + release.artist;
  img.loading = eager ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.width = 1254;
  img.height = 1254;
  return img;
}
function link(label, url, className = 'btn') {
  const anchor = el('a', className, label);
  anchor.href = url;
  if (url.startsWith('https://')) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  return anchor;
}
function statusText(release, latest, comingSoon) {
  if (comingSoon) return 'Coming ' + dateLabel(release.releaseDate);
  return release.id === latest?.id ? 'Latest release' : 'Out now';
}
function releaseTile(release, latest, artist, comingSoon, compact = false) {
  const card = el('article', compact ? 'release' : 'release-tile');
  card.dataset.releaseId = release.id;
  const cover = el('div', 'cover');
  cover.append(coverImage(release));
  const status = el('p', 'release-status', statusText(release, latest, comingSoon));
  const heading = el('h3', null, release.title);
  const info = el('p', 'release-details', compact ? release.artist + ' · ' + release.type : release.type);
  if (compact && artist?.page) {
    heading.replaceChildren(link(release.title, artist.page + '#release-' + release.id, 'release-title-link'));
  }
  if (!compact) card.id = 'release-' + release.id;
  card.append(cover, status, heading, info);
  return card;
}
function streamingLinks(artist) {
  const actions = el('div', 'actions streaming-links');
  if (artist?.spotify) actions.append(link('Spotify', artist.spotify, 'btn primary'));
  if (artist?.appleMusic) actions.append(link('Apple Music', artist.appleMusic));
  if (artist?.links) actions.append(link('All music & socials', artist.links));
  return actions;
}
function renderFeatured(container, release, artist) {
  if (!container) return;
  if (!release) {
    const actions = streamingLinks(artist);
    container.replaceChildren(el('p', 'release-message', artist?.catalogMessage || 'Music release details coming soon.'));
    if (actions.childElementCount) container.append(actions);
    return;
  }
  const artwork = el('div', 'featured-art');
  artwork.append(coverImage(release, true));
  const body = el('div', 'featured-copy');
  body.append(el('p', 'release-status', 'Latest release' + (release.releaseDate ? ' · ' + dateLabel(release.releaseDate) : '')));
  body.append(el('h3', null, release.title));
  if (release.description) body.append(el('p', null, release.description));
  const actions = streamingLinks(artist);
  if (actions.childElementCount) body.append(actions);
  container.replaceChildren(artwork, body);
}

function renderNews(container, latest, upcoming, artists) {
  if (!container) return;
  const cards = [];
  if (latest) {
    const article = el('article');
    article.append(el('p', 'meta', 'Latest release'), el('h3', null, latest.title + ' — Out Now'));
    article.append(el('p', null, latest.description || latest.artist + ' • ' + latest.type + (latest.releaseDate ? ' · ' + dateLabel(latest.releaseDate) : '')));
    const artist = artists[latest.artist];
    if (artist?.page) article.append(link('View artist', artist.page + '#music', 'text-link'));
    cards.push(article);
  }
  if (upcoming.length) {
    const article = el('article');
    article.append(el('p', 'meta', 'Coming next'), el('h3', null, 'Upcoming releases'));
    upcoming.slice(0, 3).forEach(release => article.append(el('p', null, release.title + ' · ' + dateLabel(release.releaseDate))));
    cards.push(article);
  }
  const video = el('article');
  video.append(el('p', 'meta', 'Official video'), el('h3', null, 'Meet Me Tomorrow'),
    el('p', null, 'A message of support from 404//SANITY for anyone fighting a battle in silence.'),
    link('Watch the video', '#videos', 'text-link'));
  cards.push(video);
  container.replaceChildren(...cards);
}

async function loadReleaseData() {
  const targets = document.querySelectorAll('[data-release-target]');
  if (!targets.length) return;
  try {
    const response = await fetch('data/releases.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Could not load release data');
    const data = await response.json();
    if (!Array.isArray(data.releases)) throw new Error('Invalid release data');
    const artistName = document.body.dataset.artist;
    const artists = data.artists || {};
    // Only show artists intentionally listed in the public artist map.
    const releases = data.releases.filter(r => artists[r.artist] && (!artistName || r.artist === artistName));
    const { released, upcoming } = releaseGroups(releases, todayISO());
    const latest = released[0];

    const homeGrid = document.querySelector('#release-grid');
    if (homeGrid) {
      const recent = released.slice(0, 3);
      homeGrid.replaceChildren(...recent.map(r => releaseTile(r, latest, artists[r.artist], false, true)));
      if (!recent.length) homeGrid.append(el('p', 'release-message', 'New releases are on the way.'));
    }
    const releasedGrid = document.querySelector('#released-release-cards');
    if (releasedGrid) {
      releasedGrid.replaceChildren(...released.map(r => releaseTile(r, latest, artists[r.artist], false)));
      if (!released.length) {
        if (releasedGrid.closest('section')?.hasAttribute('data-hide-empty')) releasedGrid.closest('section').hidden = true;
        else releasedGrid.append(el('p', 'release-message', 'Stay tuned for new music.'));
      } else if (releasedGrid.closest('section')) releasedGrid.closest('section').hidden = false;
    }
    const upcomingGrid = document.querySelector('#upcoming-release-cards');
    if (upcomingGrid) {
      upcomingGrid.replaceChildren(...upcoming.map(r => releaseTile(r, latest, artists[r.artist], true)));
      if (!upcoming.length) upcomingGrid.append(el('p', 'release-message', 'No upcoming releases announced.' + (artistName === '404//SANITY' ? ' Follow 404//SANITY for updates.' : '')));
      if (!upcoming.length && (!artistName || upcomingGrid.closest('section')?.hasAttribute('data-hide-empty'))) upcomingGrid.closest('section').hidden = true;
      else if (upcoming.length) upcomingGrid.closest('section').hidden = false;
    }
    renderFeatured(document.querySelector('#featured-release'), latest, artists[artistName]);
    renderNews(document.querySelector('#news-grid'), latest, upcoming, artists);
    // Links to a release may arrive before the asynchronous catalogue loads.
    const hash = window.location.hash;
    if (hash.startsWith('#release-')) document.getElementById(hash.slice(1))?.scrollIntoView();
  } catch (error) {
    console.error('SouthKings release data error:', error);
    targets.forEach(target => {
      target.replaceChildren(el('p', 'release-message', 'Release information is temporarily unavailable.'));
      if (!document.body.dataset.artist || document.body.dataset.artist === '404//SANITY') {
        target.append(link('Find 404//SANITY on streaming services', 'https://linktr.ee/southkingsrecordsinc', 'text-link'));
      }
    });
  }
}
loadReleaseData();
