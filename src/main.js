import './styles/main.css';
import { createStudentController } from './views/studentView.js';
import { createInstructorController } from './views/instructorView.js';
import { createTakeHomeController } from './views/takeHomeView.js';
import { preloadCatalogImages } from './data/mediaCatalog.js';
import { createWsiTestController } from './views/wsiTestView.js';
import { openTutorDrawer } from './components/tutorDrawer.js';
import { isLiveAIConfigured } from './services/aiTutor.js';
import { getTheme, setTheme } from './services/storage.js';

const appRoot = document.getElementById('app');

let activeRoute = null; // 'student' | 'instructor'
let activeController = null;
let viewRoot = null;

setTheme(getTheme());
preloadCatalogImages();

function parseHash() {
  const raw = window.location.hash || '#/';
  const path = raw.replace(/^#/, '');
  if (path.startsWith('/wsi-test')) return { route: 'wsi-test' };
  if (path.startsWith('/take-home') || path.startsWith('/step1')) return { route: 'take-home' };
  if (path.startsWith('/instructor')) return { route: 'instructor', tab: 'classroom' };
  if (path.startsWith('/analytics')) return { route: 'instructor', tab: 'analytics' };
  if (path.startsWith('/verify')) return { route: 'instructor', tab: 'verify' };
  const joinMatch = path.match(/^\/join\/([A-Za-z0-9]+)/i);
  if (joinMatch) return { route: 'student', joinCode: joinMatch[1].toUpperCase() };
  return { route: 'student', joinCode: null };
}

function updateThemeButton() {
  const btn = appRoot.querySelector('#theme-toggle-btn');
  if (!btn) return;
  const curTheme = getTheme();
  const nextThemeLabel = curTheme === 'dark' ? 'Light' : curTheme === 'light' ? 'Auto' : 'Dark';
  btn.textContent = `Theme: ${nextThemeLabel}`;
}

function mountShell() {
  const isInst = activeRoute === 'instructor';
  const isTakeHome = activeRoute === 'take-home';
  appRoot.innerHTML = `
    <div class="wrap">
      <div class="masthead">
        <div class="kicker">
          <span>IMC 530 · Acute &amp; chronic inflammation · UB Jacobs School of Medicine</span>
          <div class="header-actions no-print">
            ${isLiveAIConfigured() ? `<button type="button" class="btn sm primary" id="global-ai-tutor-btn" title="Ask the IMC 530 Pathology AI Tutor">✦ Ask AI Tutor</button>` : ''}
            <a href="#/take-home" class="icon-btn ${isTakeHome ? 'active' : ''}" title="High-Yield Take-Home &amp; USMLE Step 1 Summary">Take-Home / Step 1</a>
            <button type="button" class="icon-btn" id="theme-toggle-btn" title="Cycle theme"></button>
            ${
              isInst || isTakeHome
                ? `<a href="#/" class="icon-btn">Student View ↗</a>`
                : `<a href="#/instructor" class="icon-btn">Instructor Console</a>`
            }
          </div>
        </div>
        <h1>Pathology of acute &amp; chronic inflammation</h1>
        <p class="sub">${isTakeHome ? 'High-yield take-home summary &amp; USMLE Step 1 rapid review.' : 'Three guided cases. Look first, name second.'}</p>
      </div>
      <div id="view-root"></div>
      <footer class="site-footer instructor-only no-print">
        <span>UB Jacobs School of Medicine · IMC 530 Active Learning</span>
        <span>
          <a href="#/">Student View</a> ·
          <a href="#/take-home">Take-Home / Step 1</a> ·
          <a href="#/instructor">Instructor Console</a> ·
          <a href="#/analytics">Student Analytics</a> ·
          <a href="#/verify">Verify Images &amp; Pins</a>
        </span>
      </footer>
    </div>`;

  updateThemeButton();
  appRoot.querySelector('#global-ai-tutor-btn')?.addEventListener('click', () => {
    openTutorDrawer({
      type: 'ai-chat',
      kicker: 'Live AI Tutor · IMC 530',
      title: 'Ask the Pathology AI Tutor',
      caseContext:
        'UB Jacobs School of Medicine IMC 530 — Acute & Chronic Inflammation. Cases: (1) Acute Suppurative Appendicitis, (2) Bleeding Chronic Peptic Ulcer, (3) Tuberculous Caseating Granuloma, plus Normal vs. Abnormal tissue orientation.',
    });
  });
  appRoot.querySelector('#theme-toggle-btn')?.addEventListener('click', () => {
    const cur = getTheme();
    const next = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto';
    setTheme(next);
    updateThemeButton();
  });

  viewRoot = appRoot.querySelector('#view-root');
}

function rerenderView() {
  if (!activeController) return;
  if (!viewRoot || !appRoot.contains(viewRoot)) {
    mountShell();
  }
  viewRoot.innerHTML = activeController.render();
  activeController.bindEvents(viewRoot);
}

function syncRoute() {
  const parsed = parseHash();
  if (parsed.route !== activeRoute) {
    if (activeController?.destroy) activeController.destroy();
    activeRoute = parsed.route;
    if (parsed.route === 'instructor') {
      activeController = createInstructorController(rerenderView, parsed.tab);
    } else if (parsed.route === 'wsi-test') {
      activeController = createWsiTestController();
    } else if (parsed.route === 'take-home') {
      activeController = createTakeHomeController(rerenderView);
    } else {
      activeController = createStudentController(rerenderView);
    }
    mountShell();
  } else if (parsed.route === 'instructor' && activeController?.setTab) {
    activeController.setTab(parsed.tab);
  }

  rerenderView();

  if (parsed.route === 'student' && parsed.joinCode && activeController?.joinLiveRoom) {
    history.replaceState(null, '', '#/');
    activeController.joinLiveRoom(parsed.joinCode);
  }
}

window.addEventListener('hashchange', syncRoute);
syncRoute();
