const marketProjects = ['spawn', 'breakpoint'];
const pages = ['about-page', 'projects-page', 'experiences-page', 'marketplace-page',
  ...marketProjects.map(project => project + '-page'), 'music-page'];

const tune = document.getElementById('tune');
const aboutMiniAlbumAudio = document.getElementById('aboutMiniAlbumAudio');
let backgroundGain = 1;
let backgroundFadeFrame;
let backgroundSuspended = false;

const musicVolume = document.getElementById('music-volume');
const soundVolume = document.getElementById('sound-volume');
const musicVolumeValue = document.getElementById('music-volume-value');
const soundVolumeValue = document.getElementById('sound-volume-value');
const musicSliderBox = document.getElementById('music-slider-box');
const soundSliderBox = document.getElementById('sound-slider-box');

const ABOUT_RECORD_VOLUME_MULTIPLIER = 0.18;

function updateMinecraftSlider(input, valueText, box) {
  if (!input || !valueText || !box) return;
  const value = Number(input.value);
  valueText.textContent = value;
  box.style.setProperty('--slider-fill', value + '%');
}

function getMusicVolume() {
  return musicVolume ? Number(musicVolume.value) / 100 : 0.20;
}

function getSoundVolume() {
  return soundVolume ? Number(soundVolume.value) / 100 : 0.45;
}

function getSoundEffectGain(type) {
  if (type === 'levelup') return 0.09;
  return 0.55;
}

function applyMusicVolume() {
  if (!musicVolume) return;
  const volume = getMusicVolume();
  tune.volume = volume * backgroundGain;
  if (aboutMiniAlbumAudio) {
    aboutMiniAlbumAudio.volume = volume * ABOUT_RECORD_VOLUME_MULTIPLIER;
  }
  updateMinecraftSlider(musicVolume, musicVolumeValue, musicSliderBox);
}

function applySoundVolume() {
  updateMinecraftSlider(soundVolume, soundVolumeValue, soundSliderBox);
}

const SOUND_EFFECT_URLS = {
  click: 'sound effects/sfx-button-click.mp3',
  levelup: 'sound effects/sfx-level-up.mp3'
};

let uiAudioContext = null;
const uiSoundBuffers = {};
const htmlSoundPools = {};

function getUiAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!uiAudioContext) {
    uiAudioContext = new AudioContextClass({ latencyHint: 'interactive' });
  }

  if (uiAudioContext.state === 'suspended') {
    uiAudioContext.resume().catch(function () {});
  }

  return uiAudioContext;
}

function buildHtmlSoundPool(type) {
  const url = SOUND_EFFECT_URLS[type];
  if (!url || htmlSoundPools[type]) return;

  htmlSoundPools[type] = Array.from({ length: 8 }, function () {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.load();
    return audio;
  });
}

function preloadUiSound(type) {
  const url = SOUND_EFFECT_URLS[type];
  if (!url || uiSoundBuffers[type]) return;

  buildHtmlSoundPool(type);

  const ctx = getUiAudioContext();
  if (!ctx) return;

  fetch(url)
    .then(function (response) { return response.arrayBuffer(); })
    .then(function (arrayBuffer) { return ctx.decodeAudioData(arrayBuffer); })
    .then(function (buffer) { uiSoundBuffers[type] = buffer; })
    .catch(function () {
    });
}

function preloadAllUiSounds() {
  preloadUiSound('click');
  preloadUiSound('levelup');
}

function playHtmlSoundFallback(type) {
  buildHtmlSoundPool(type);
  const pool = htmlSoundPools[type] || htmlSoundPools.click;
  if (!pool || !pool.length) return;

  const sound = pool.find(function (audio) { return audio.paused || audio.ended; }) || pool[0];
  sound.pause();
  sound.volume = Math.min(1, getSoundVolume() * getSoundEffectGain(type));

  try {
    const clickOffset = sound.duration && sound.duration > 0.55 ? 0.5 : 0;
    sound.currentTime = type === 'click' ? clickOffset : 0;
  } catch (error) {
    sound.currentTime = 0;
  }

  sound.play().catch(function () {});
}

function playSoundEffect(type) {
  type = type || 'click';
  const volume = getSoundVolume() * getSoundEffectGain(type);
  if (volume <= 0) return;

  const ctx = getUiAudioContext();
  const buffer = uiSoundBuffers[type] || uiSoundBuffers.click;

  if (ctx && buffer) {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);

    const startOffset = type === 'click' ? Math.min(0.5, Math.max(0, buffer.duration - 0.03)) : 0;
    source.start(0, startOffset);
    return;
  }

  playHtmlSoundFallback(type);
}

function isLevelUpButton(control) {
  const label = (control.textContent || '').trim().toLowerCase();
  const inlineClick = (control.getAttribute('onclick') || '').toLowerCase();
  const ariaLabel = (control.getAttribute('aria-label') || '').toLowerCase();

  return label.includes('about me') ||
    label.includes('contact me') ||
    ariaLabel.includes('contact') ||
    inlineClick.includes("showpage('about-page')") ||
    inlineClick.includes('showpage("about-page")') ||
    inlineClick.includes("openmodal('contact')") ||
    inlineClick.includes('openmodal("contact")');
}

function shouldPlayUiSound(event) {
  if (event.button !== undefined && event.button !== 0) return false;

  const control = event.target.closest('button, a, [role="button"]');
  if (!control) return false;

  if (control.matches('input, textarea, select')) return false;
  if (event.target.closest('input[type="range"], textarea, select')) return false;

  return control;
}

document.addEventListener('pointerdown', function (event) {
  const control = shouldPlayUiSound(event);
  if (!control) return;

  preloadAllUiSounds();
  playSoundEffect(isLevelUpButton(control) ? 'levelup' : 'click');
}, true);

document.addEventListener('touchstart', preloadAllUiSounds, { once: true, passive: true });
document.addEventListener('mouseover', preloadAllUiSounds, { once: true, passive: true });
document.addEventListener('DOMContentLoaded', function () {
  buildHtmlSoundPool('click');
  buildHtmlSoundPool('levelup');
});

if (musicVolume) {
  musicVolume.addEventListener('input', applyMusicVolume);
  applyMusicVolume();
}

if (soundVolume) {
  soundVolume.addEventListener('input', applySoundVolume);
  applySoundVolume();
}

async function startBackgroundMusic() {
  if (backgroundSuspended) return;
  try {
    await tune.play();
    document.removeEventListener('click', startBackgroundMusic);
    document.removeEventListener('keydown', startBackgroundMusic);
  } catch {
    // A browser may require a user interaction before playing audio.
  }
}

function fadeBackgroundMusic(suspend) {
  if (backgroundSuspended === suspend) return;
  backgroundSuspended = suspend;
  cancelAnimationFrame(backgroundFadeFrame);
  const from = backgroundGain;
  const to = suspend ? 0 : 1;
  const start = performance.now();

  if (!suspend) startBackgroundMusic();

  function update(now) {
    const progress = Math.min(Math.max((now - start) / 450, 0), 1);
    const eased = progress * progress * (3 - 2 * progress);
    backgroundGain = from + (to - from) * eased;
    tune.volume = getMusicVolume() * backgroundGain;
    if (progress < 1) {
      backgroundFadeFrame = requestAnimationFrame(update);
    } else if (suspend) {
      tune.pause();
    }
  }

  backgroundFadeFrame = requestAnimationFrame(update);
}

document.addEventListener('click', startBackgroundMusic);
document.addEventListener('keydown', startBackgroundMusic);
startBackgroundMusic();

function openMusicPage() {
  showPage('music-page');
}

const aboutPage = document.getElementById('about-page');
const bookStage = document.getElementById('aboutOpenStage');
const bookLeaf = bookStage.querySelector('.book-leaf');
const previousPages = document.getElementById('bookPrevious');
const nextPages = document.getElementById('bookNext');
const bookAnnouncement = document.getElementById('bookAnnouncement');

let bookTurnRevision = 0;

function setBookSpread(index, turning = false) {
  const revision = ++bookTurnRevision;
  const returning = turning && index === 0;
  bookStage.classList.toggle('book-returning', returning);
  bookStage.classList.toggle('book-turned', index === 1);
  if (returning) {
    const transitions = bookLeaf.getAnimations().filter(animation => animation.transitionProperty === 'transform');
    Promise.allSettled(transitions.map(animation => animation.finished)).then(() => {
      if (revision === bookTurnRevision) bookStage.classList.remove('book-returning');
    });
  }
  previousPages.disabled = index === 0;
  nextPages.disabled = index === 1;

  for (const face of bookStage.querySelectorAll('[data-spread]')) {
    face.inert = Number(face.dataset.spread) !== index;
    face.setAttribute('aria-hidden', String(face.inert));
  }

  bookAnnouncement.textContent = index === 0 ? 'Pages 1 and 2 of 4' : 'Pages 3 and 4 of 4';
}

function turnBook(forward) {
  setBookSpread(forward ? 1 : 0, true);
  if (forward) {
    resetAboutRecord();
  }
  (forward ? previousPages : nextPages).focus({ preventScroll: true });
}

previousPages.addEventListener('click', () => turnBook(false));
nextPages.addEventListener('click', () => turnBook(true));

aboutPage.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const arrow = { ArrowRight: nextPages, ArrowLeft: previousPages }[event.key];
  if (arrow && !arrow.disabled) {
    event.preventDefault();
    arrow.click();
  }
});

const aboutBookTarget = document.getElementById('about-book-target');
const aboutFeatherFrame = document.getElementById('about-feather-frame');
const aboutFeatherCursor = document.getElementById('about-feather-cursor');
const aboutBookScrambleText = document.getElementById('aboutBookScrambleText');
const aboutBookHeading = aboutBookScrambleText?.innerHTML;
const aboutOpenFeather = document.getElementById('aboutOpenFeather');
const aboutTypingTitle = document.querySelector('#about-page .about-typing-title');

let aboutFeatherDragging = false;
let aboutFeatherPointerId = null;
let aboutBookScrambleTimeout = null;
let aboutFeatherWritingRun = 0;
let aboutHeadingMeasureProbe = null;

function clearAboutBookScrambleTimeout() {
  if (aboutBookScrambleTimeout) {
    window.clearTimeout(aboutBookScrambleTimeout);
    aboutBookScrambleTimeout = null;
  }
}

function showFinishedAboutHeading() {
  if (!aboutBookScrambleText) return;
  aboutBookScrambleText.innerHTML = aboutBookHeading;
}

function waitForAboutAnimation(milliseconds) {
  return new Promise(resolve => {
    aboutBookScrambleTimeout = window.setTimeout(() => {
      aboutBookScrambleTimeout = null;
      resolve();
    }, milliseconds);
  });
}

async function animateAboutFeather(keyframes, options) {
  if (!aboutOpenFeather) return;

  const finalFrame = keyframes[keyframes.length - 1] || {};

  if (typeof aboutOpenFeather.animate !== 'function') {
    if (finalFrame.transform) aboutOpenFeather.style.transform = finalFrame.transform;
    return;
  }

  aboutOpenFeather.getAnimations?.().forEach(animation => animation.cancel());

  const animation = aboutOpenFeather.animate(keyframes, {
    fill: 'forwards',
    ...options
  });

  try {
    await animation.finished;
  } catch (error) {
    return;
  }

  if (finalFrame.transform) aboutOpenFeather.style.transform = finalFrame.transform;
  animation.cancel();
}

function getAboutHeadingMeasureProbe() {
  if (aboutHeadingMeasureProbe || !aboutBookScrambleText) {
    return aboutHeadingMeasureProbe;
  }

  const computed = window.getComputedStyle(aboutBookScrambleText);
  aboutHeadingMeasureProbe = document.createElement('span');
  aboutHeadingMeasureProbe.setAttribute('aria-hidden', 'true');
  Object.assign(aboutHeadingMeasureProbe.style, {
    position: 'fixed',
    left: '-99999px',
    top: '-99999px',
    visibility: 'hidden',
    pointerEvents: 'none',
    whiteSpace: 'pre',
    fontFamily: computed.fontFamily,
    fontSize: computed.fontSize,
    fontStyle: computed.fontStyle,
    fontWeight: computed.fontWeight,
    letterSpacing: computed.letterSpacing,
    lineHeight: computed.lineHeight
  });
  document.body.appendChild(aboutHeadingMeasureProbe);
  return aboutHeadingMeasureProbe;
}

function measureAboutHeadingWidth(value) {
  const probe = getAboutHeadingMeasureProbe();
  if (!probe) return 0;
  probe.textContent = value;
  return probe.getBoundingClientRect().width;
}

async function runAboutFeatherWriting() {
  if (!aboutBookScrambleText || !aboutOpenFeather || !aboutTypingTitle) return;

  clearAboutBookScrambleTimeout();
  const thisRun = ++aboutFeatherWritingRun;
  const targetText = aboutTypingTitle.getAttribute('aria-label');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  aboutOpenFeather.getAnimations?.().forEach(animation => animation.cancel());
  aboutOpenFeather.style.transform = '';
  aboutOpenFeather.classList.remove('is-writing', 'is-finished');

  if (reducedMotion) {
    showFinishedAboutHeading();
    bookStage.classList.add('intro-revealed');
    return;
  }

  aboutBookScrambleText.textContent = '';

  await waitForAboutAnimation(440);
  if (thisRun !== aboutFeatherWritingRun || !aboutPage?.classList.contains('about-book-open')) return;

  const featherRect = aboutOpenFeather.getBoundingClientRect();
  const titleRect = aboutTypingTitle.getBoundingClientRect();

  const featherTipX = featherRect.left + featherRect.width * 0.12;
  const featherTipY = featherRect.top + featherRect.height * 0.88;
  const writingStartX = titleRect.left + 1;
  const writingStartY = titleRect.bottom - Math.max(1, titleRect.height * 0.13);

  const layoutScale = Math.max(0.001, Number(window.aboutBookLayoutScale) || 1);
  const baseX = (writingStartX - featherTipX) / layoutScale;
  const baseY = (writingStartY - featherTipY) / layoutScale;
  let currentX = 0;
  let currentY = 0;

  aboutOpenFeather.classList.add('is-writing');

  await animateAboutFeather([
    { transform: 'translate3d(0, 0, 0) scale(1)' },
    { transform: `translate3d(${baseX * 0.62}px, ${baseY * 0.62}px, 0) scale(0.82)`, offset: 0.72 },
    { transform: `translate3d(${baseX}px, ${baseY}px, 0) scale(0.68)` }
  ], {
    duration: 760,
    easing: 'cubic-bezier(.2,.82,.24,1)'
  });

  currentX = baseX;
  currentY = baseY;

  for (let index = 1; index <= targetText.length; index += 1) {
    if (thisRun !== aboutFeatherWritingRun || !aboutPage?.classList.contains('about-book-open')) return;

    const prefix = targetText.slice(0, index);
    const character = targetText[index - 1];
    const writtenWidth = measureAboutHeadingWidth(prefix);
    const nextX = baseX + writtenWidth;
    const nextY = baseY + (index % 2 === 0 ? -1.5 : 1.5);
    const duration = character === ' ' ? 55 : (character === ',' || character === '.' ? 115 : 82);

    await animateAboutFeather([
      { transform: `translate3d(${currentX}px, ${currentY}px, 0) scale(0.68)` },
      { transform: `translate3d(${nextX}px, ${nextY}px, 0) scale(0.68)` }
    ], {
      duration,
      easing: 'ease-in-out'
    });

    if (thisRun !== aboutFeatherWritingRun) return;
    aboutBookScrambleText.textContent = prefix;
    currentX = nextX;
    currentY = nextY;
  }

  showFinishedAboutHeading();
  await waitForAboutAnimation(180);
  if (thisRun !== aboutFeatherWritingRun || !aboutPage?.classList.contains('about-book-open')) return;

  const settledX = currentX + 5;
  const settledY = currentY - 22;
  const settledTransform = `translate3d(${settledX}px, ${settledY}px, 0) scale(0.68)`;

  await animateAboutFeather([
    { transform: `translate3d(${currentX}px, ${currentY}px, 0) scale(0.68)` },
    { transform: settledTransform }
  ], {
    duration: 220,
    easing: 'ease-out'
  });

  if (thisRun !== aboutFeatherWritingRun || !aboutPage?.classList.contains('about-book-open')) return;

  aboutOpenFeather.style.transform = settledTransform;
  aboutOpenFeather.classList.remove('is-writing');
  aboutOpenFeather.classList.add('is-finished');
  bookStage.classList.add('intro-revealed');
}

function forceAboutFeatherHome() {
  if (!aboutOpenFeather) return;

  aboutOpenFeather.getAnimations?.().forEach(animation => animation.cancel());
  aboutOpenFeather.classList.remove('is-writing', 'is-finished');
  aboutOpenFeather.style.transform = 'translate3d(0, 0, 0) scale(1)';

  window.requestAnimationFrame(() => {
    if (!aboutOpenFeather.classList.contains('is-writing')) {
      aboutOpenFeather.style.transform = '';
    }
  });
}

function runAboutBookScramble() {
  runAboutFeatherWriting();
}

function resetAboutBookHeading() {
  bookStage.classList.remove('intro-revealed');
  clearAboutBookScrambleTimeout();
  aboutFeatherWritingRun += 1;

  forceAboutFeatherHome();

  if (!aboutBookScrambleText) return;
  aboutBookScrambleText.textContent = '';
}

function positionAboutFeather(clientX, clientY) {
  if (!aboutFeatherCursor) return;
  aboutFeatherCursor.style.left = clientX + 'px';
  aboutFeatherCursor.style.top = clientY + 'px';
}

function pointerIsOverAboutBook(clientX, clientY) {
  if (!aboutBookTarget) return false;
  const rect = aboutBookTarget.getBoundingClientRect();
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

function finishAboutFeatherDrag(openBook, event) {
  if (!aboutFeatherDragging) return;

  aboutFeatherDragging = false;
  document.body.classList.remove('dragging-about-feather');
  aboutBookTarget?.classList.remove('drop-ready');

  if (
    event &&
    aboutFeatherFrame &&
    aboutFeatherPointerId !== null &&
    aboutFeatherFrame.hasPointerCapture?.(aboutFeatherPointerId)
  ) {
    aboutFeatherFrame.releasePointerCapture(aboutFeatherPointerId);
  }

  aboutFeatherPointerId = null;

  if (openBook) {
    aboutPage?.classList.add('about-book-open');
    resetAboutBookHeading();
    runAboutBookScramble();
  }

  if (aboutFeatherFrame) {
    aboutFeatherFrame.src = 'images/featherframe.jpg';
  }
}

function resetAboutInteraction() {
  if (!aboutPage) return;

  setBookSpread(0);
  aboutPage.classList.add('about-book-open');
  aboutFeatherDragging = false;
  aboutFeatherPointerId = null;
  document.body.classList.remove('dragging-about-feather');

  resetAboutBookHeading();
  runAboutBookScramble();
}

if (aboutFeatherFrame) {
  aboutFeatherFrame.addEventListener('pointerdown', event => {
    if (aboutPage?.classList.contains('about-book-open')) return;

    event.preventDefault();
    aboutFeatherDragging = true;
    aboutFeatherPointerId = event.pointerId;
    aboutFeatherFrame.setPointerCapture?.(event.pointerId);
    aboutFeatherFrame.src = 'images/frame.jpg';
    document.body.classList.add('dragging-about-feather');
    positionAboutFeather(event.clientX, event.clientY);
  });
}

window.addEventListener('pointermove', event => {
  if (!aboutFeatherDragging || event.pointerId !== aboutFeatherPointerId) return;

  event.preventDefault();
  positionAboutFeather(event.clientX, event.clientY);
  aboutBookTarget?.classList.toggle(
    'drop-ready',
    pointerIsOverAboutBook(event.clientX, event.clientY)
  );
}, { passive: false });

window.addEventListener('pointerup', event => {
  if (!aboutFeatherDragging || event.pointerId !== aboutFeatherPointerId) return;
  finishAboutFeatherDrag(pointerIsOverAboutBook(event.clientX, event.clientY), event);
});

window.addEventListener('pointercancel', event => {
  if (!aboutFeatherDragging || event.pointerId !== aboutFeatherPointerId) return;
  finishAboutFeatherDrag(false, event);
});

function showPage(pageId) {
  const previousProject = marketProjects.find(project =>
    document.getElementById(project + '-page').classList.contains('active'));
  if (pageId !== 'about-page') resetAboutRecord();
  document.getElementById('home-screen').classList.add('hidden');
  pages.forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(pageId).classList.add('active');

  if (pageId === 'marketplace-page') {
    if (previousProject) {
      document.getElementById(previousProject + '-listing').focus();
      return;
    }
    document.getElementById('market-title').focus({ preventScroll: true });
  }
  const project = marketProjects.find(name => pageId === name + '-page');
  if (project) document.getElementById(project + '-title').focus({ preventScroll: true });
  if (pageId === 'about-page') {
    resetAboutInteraction();
    nextPages.focus({ preventScroll: true });
  }

  window.scrollTo(0, 0);
}

function goHome() {
  resetAboutRecord();
  aboutFeatherWritingRun += 1;
  clearAboutBookScrambleTimeout();
  forceAboutFeatherHome();
  showFinishedAboutHeading();

  pages.forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById('home-screen').classList.remove('hidden');
  window.scrollTo(0, 0);
}

const content = {
  contact: {
    title: '',
    html: `
      <div class="contact-sign-wrap">
        <div class="contact-sign">
          <div class="contact-sign-question">Want to build something together?</div>
          <div class="contact-sign-subtext">Opportunities, collaborations, and creative projects</div>
          <div class="contact-sign-buttons">
            <a class="contact-sign-btn" href="https://www.github.com/Vedikgannoji/" target="_blank" rel="noopener noreferrer" aria-label="Open GitHub">
              <img src="images/icon-github.png" alt="GitHub">
            </a>
            <a class="contact-sign-btn" href="https://www.linkedin.com/in/vedik-gannoji/" target="_blank" rel="noopener noreferrer" aria-label="Open LinkedIn">
              <img src="images/icon-linkedin.png" alt="LinkedIn">
            </a>
            <button class="contact-sign-btn" type="button" aria-label="Show email address" aria-haspopup="dialog" onclick="openEmailDialog()">
              <img src="images/icon-email.png" alt="Email">
            </button>
          </div>
        </div>
      </div>
    `
  }
};

function openModal(key) {
  const modalBox = document.getElementById('modal-box');
  const closeButton = modalBox.querySelector('.close-btn');
  modalBox.classList.toggle('contact-modal', key === 'contact');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = content[key].title;
  document.getElementById('modal-body').innerHTML = content[key].html;
  document.getElementById('modal-overlay').classList.add('open');
  closeButton.focus();
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (!overlay.classList.contains('open')) return;
  overlay.classList.remove('open');
  goHome();
  document.getElementById('contact-trigger').focus();
}

const emailDialog = document.getElementById('email-dialog');
const emailAddress = document.getElementById('contact-email');
const emailCopyStatus = document.getElementById('email-copy-status');

function openEmailDialog() {
  emailCopyStatus.textContent = '';
  emailDialog.showModal();
}

async function copyContactEmail() {
  try {
    await navigator.clipboard.writeText(emailAddress.value);
    emailCopyStatus.textContent = 'Email copied';
  } catch {
    emailAddress.focus();
    emailAddress.select();
    emailCopyStatus.textContent = 'Email selected for manual copying';
  }
}

const aboutMiniAlbumPlayer = document.getElementById('aboutMiniAlbumPlayer');
const recordArt = aboutMiniAlbumPlayer.querySelector('.jukebox-art');
const recordSprite = recordArt.querySelector('.jukebox-record');
const noteField = recordArt.querySelector('.jukebox-notes');
const recordIntro = aboutPage.querySelector('.about-intro');

function resetAboutRecord(eject = false) {
  aboutMiniAlbumPlayer.dataset.state = eject ? 'ejecting' : 'idle';
  aboutMiniAlbumAudio.pause();
  aboutMiniAlbumAudio.currentTime = 0;
  aboutMiniAlbumAudio.muted = false;
  aboutMiniAlbumPlayer.classList.remove('is-playing');
  aboutMiniAlbumPlayer.setAttribute('aria-label', 'Insert disk and play music');
  fadeBackgroundMusic(false);
}

function sizeAboutNotes() {
  const art = recordArt.getBoundingClientRect();
  if (!art.height) return;
  const scale = art.height / recordArt.offsetHeight;
  const clearance = noteField.getBoundingClientRect().bottom - recordIntro.getBoundingClientRect().bottom;
  recordArt.style.setProperty('--note-space', Math.max(0, Math.min(144, clearance / scale - 12)) + 'px');
}

aboutMiniAlbumPlayer.addEventListener('click', () => {
  const state = aboutMiniAlbumPlayer.dataset.state;
  if (state === 'inserting' || state === 'ejecting') return;
  if (state === 'loaded') {
    resetAboutRecord(true);
    return;
  }

  sizeAboutNotes();
  aboutMiniAlbumPlayer.dataset.state = 'inserting';
  fadeBackgroundMusic(true);
  // Start silently during activation, then rewind and unmute on landing.
  aboutMiniAlbumAudio.muted = true;
  aboutMiniAlbumAudio.play().catch(error => {
    if (error.name !== 'AbortError') resetAboutRecord(aboutMiniAlbumPlayer.dataset.state === 'loaded');
  });
});

recordSprite.addEventListener('animationend', event => {
  if (event.animationName === 'eject-jukebox-record' && aboutMiniAlbumPlayer.dataset.state === 'ejecting') {
    aboutMiniAlbumPlayer.dataset.state = 'idle';
    return;
  }
  if (event.animationName !== 'insert-jukebox-record' || aboutMiniAlbumPlayer.dataset.state !== 'inserting') return;
  aboutMiniAlbumPlayer.dataset.state = 'loaded';
  aboutMiniAlbumAudio.currentTime = 0;
  aboutMiniAlbumAudio.muted = false;
  sizeAboutNotes();
  aboutMiniAlbumPlayer.classList.add('is-playing');
  aboutMiniAlbumPlayer.setAttribute('aria-label', 'Stop music and eject disk');
  aboutMiniAlbumAudio.play().catch(error => {
    if (error.name !== 'AbortError') resetAboutRecord(true);
  });
});

aboutMiniAlbumAudio.addEventListener('ended', () => {
  if (aboutMiniAlbumPlayer.dataset.state === 'loaded') resetAboutRecord(true);
});
new ResizeObserver(sizeAboutNotes).observe(recordIntro);
window.addEventListener('resize', sizeAboutNotes);

document.querySelectorAll('.about-mini-album-player').forEach(function (interactiveArea) {
  ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'].forEach(function (eventName) {
    interactiveArea.addEventListener(eventName, function (event) {
      event.stopPropagation();
    });
  });
});

function overlayClick(e) {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !emailDialog.open) closeModal();
});

const market = document.getElementById('marketplace-page');
const stallButtons = market.querySelectorAll('[data-stall]');
for (const button of stallButtons) {
  button.addEventListener('click', () => {
    for (const choice of stallButtons) {
      const selected = choice === button;
      choice.setAttribute('aria-pressed', String(selected));
      document.getElementById(choice.dataset.stall).hidden = !selected;
    }
  });
}

const challenges = [
  'Build a terminal aquarium where every passing test adds a fish.',
  'Turn a Git commit history into a skyline, one tower per day.',
  'Make a tiny traffic simulator with just three intersections and no traffic lights.',
  'Turn API response times into a drum loop. What does a slow request sound like?',
  'Build a pixel garden that grows a new leaf each time you finish a study session.'
];
let chestDeck = [];
market.querySelector('#draw-challenge').addEventListener('click', event => {
  if (!chestDeck.length) chestDeck = [...challenges];
  const index = Math.floor(Math.random() * chestDeck.length);
  market.querySelector('#market-challenge').textContent = chestDeck.splice(index, 1)[0];
  event.currentTarget.textContent = 'Draw another challenge';
});

document.getElementById('spawn-copy-command').addEventListener('click', async event => {
  const button = event.currentTarget;
  const command = document.getElementById('spawn-install-command');
  const status = document.getElementById('spawn-copy-status');
  try {
    await navigator.clipboard.writeText(command.textContent);
    button.textContent = 'Copied!';
    status.textContent = 'Install command copied.';
    const check = document.createElement('span');
    check.className = 'spawn-copy-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '\u2713';
    status.append(check);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(command);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = 'Command selected. Press Ctrl+C or Command+C to copy.';
  }
});
