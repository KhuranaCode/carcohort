import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App.jsx';
import { todayInIST } from '../src/utils.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Poll instead of a fixed 200ms flush: CI runners vary in speed, and the app's
// animation loop can starve timers, making fixed-delay route checks racy.
// The assertions themselves are unchanged.
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = !!fn(); } catch {}
    if (ok) return true;
    if (Date.now() - t0 > ms) return false;
    await sleep(50);
  }
};
const results = [];
const check = (name, cond) => { results.push([name, !!cond]); if (!cond) throw new Error('smoke failed: ' + name); };
const text = () => document.body.textContent || '';
const btn = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === label);

export async function runSmoke() {
  // Offer dates are Indian calendar dates, so "today" must be the IST date. With
  // toISOString() an offer that ran out at IST midnight still looked live until
  // 05:30 IST, because the UTC date was still yesterday.
  check('today is the IST date just after midnight IST', todayInIST(new Date('2026-12-16T20:30:00Z')) === '2026-12-17');
  check('today is the IST date late in the IST evening', todayInIST(new Date('2026-12-16T18:00:00Z')) === '2026-12-16');
  check('an offer that ended yesterday IST counts as expired', '2026-12-16' < todayInIST(new Date('2026-12-16T20:30:00Z')));

  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.error?.message || e.message)));
  // React logs invalid DOM nesting (e.g. a link inside a link) via console.error.
  const nestingWarnings = [];
  const origError = console.error;
  console.error = (...args) => { if (String(args[0]).includes('validateDOMNesting')) nestingWarnings.push(String(args[0])); origError(...args); };
  window.localStorage.setItem('carcohort-v1', JSON.stringify({ user: { name: 'Smoke Tester', role: 'buyer' }, reservations: {}, alerts: {}, welcomeSeen: true }));
  const root = createRoot(document.getElementById('root'));
  root.render(React.createElement(App));
  await sleep(200);
  const nav = (hash) => { window.location.hash = hash; window.dispatchEvent(new window.HashChangeEvent('hashchange')); };

  nav('#/groups/creta-mumbai');
  check('group detail renders dealer offers', await until(() => text().includes('Dealer offers')));
  check('variant grouping present', text().includes('Variant:'));

  check('reserve button present', await until(() => !!btn('Reserve this offer')));
  btn('Reserve this offer').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('confirm modal opens', await until(() => !!btn('Confirm reservation')));
  const dlg = () => document.querySelector('[role="dialog"]');
  check('modal has dialog role, aria-modal and a title label', !!dlg() && dlg().getAttribute('aria-modal') === 'true' && document.getElementById(dlg().getAttribute('aria-labelledby'))?.textContent === 'Reserve this offer?');
  check('modal moves focus inside the dialog', dlg().contains(document.activeElement));
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  check('Escape closes the modal', await until(() => !dlg()));
  btn('Reserve this offer').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('modal reopens after Escape', await until(() => !!btn('Confirm reservation')));
  btn('Confirm reservation').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('reservation badge shows', await until(() => text().includes('Reserved (demo)')));

  nav('#/dashboard');
  check('dashboard renders without crash', await until(() => text().toLowerCase().includes('reserv')));

  nav('#/compare');
  check('compare page renders', await until(() => text().includes('Every dealer offer, side by side')));
  // Wide tables scroll sideways inside their card; without a tab stop the extra
  // columns are reachable by trackpad only, never by keyboard (WCAG 2.1.1).
  const scrollers = () => [...document.querySelectorAll('.overflow-x-auto')];
  const scrollersReachable = () => scrollers().length > 0 && scrollers().every((el) => el.tabIndex >= 0 && (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')));
  check('compare table scroller is keyboard reachable', scrollersReachable());

  nav('#/groups');
  check('groups page renders filters', await until(() => text().includes('Join buyers who want the same car') && document.querySelectorAll('select').length >= 2));
  check('every groups filter select has an accessible name', [...document.querySelectorAll('select')].every((el) => el.labels?.length || el.getAttribute('aria-label')));
  check('no nested links on the groups page', nestingWarnings.length === 0);

  nav('#/');
  check('landing renders hero', await until(() => text().includes('Bought together')));
  // The load timeline animates .hero-sweep; without the element GSAP logs
  // "target not found" on every landing visit and the light sweep never runs.
  check('hero sweep element exists for the load animation', !!document.querySelector('.hero-sweep'));

  nav('#/cars');
  check('cars page renders', await until(() => document.querySelectorAll('figure').length > 0));
  check('no nested links on the cars page', nestingWarnings.length === 0);

  nav('#/dealers');
  check('dealers page renders', await until(() => text().includes('Sample groups open for bids')));
  check('dealers table scroller is keyboard reachable', scrollersReachable());

  nav('#/request');
  check('request page renders', await until(() => text().includes('Tell dealers exactly what you want')));
  const unlabeled = [...document.querySelectorAll('form input, form select, form textarea')].filter((el) => !el.labels?.length && !el.getAttribute('aria-label'));
  check('every quote-request field has a label', unlabeled.length === 0);
  // A real submit button keeps native validation AND Enter-to-submit working;
  // a type="button" + synthetic dispatch silently breaks keyboard submission.
  check('quote form has a real submit button', !!document.querySelector('form button[type="submit"]'));

  // Quote-submit flow (runs in static demo mode, like the live site): a
  // non-numeric budget must be rejected with an inline error, not saved.
  const setVal = (el, v) => {
    const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new window.Event('input', { bubbles: true }));
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  const modelSel = document.querySelector('form select');
  const budgetIn = document.querySelector('form input[placeholder*="1700000"]');
  const dateIn = document.querySelector('form input[type="date"]');
  setVal(modelSel, modelSel.options[1].value);
  setVal(budgetIn, 'abc');
  setVal(dateIn, '2027-01-15');
  const submitBtn = () => btn('Save request & invite dealer bids (demo)');
  submitBtn().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('implausible budget is rejected with an error', await until(() => /plausible budget/i.test(text())) && !text().includes('Quote request saved'));
  setVal(budgetIn, '17,00,000');
  submitBtn().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('valid budget submits and shows confirmation', await until(() => text().includes('Quote request saved')));
  check('confirmation shows the parsed budget', text().includes('₹17.00 lakh'));

  // Dealer bid form: a demo-mode bid must not be accepted with a price the app
  // cannot read ("abc" silently did nothing) or with an absurd one (5 rupees
  // became the group's lowest offer, which is the price buyers compare against).
  root.unmount();
  window.localStorage.setItem('carcohort-v1', JSON.stringify({ user: { name: 'Smoke Dealer', role: 'dealer' }, reservations: {}, alerts: {}, joined: [], welcomeSeen: true }));
  const dealerRoot = createRoot(document.getElementById('root'));
  dealerRoot.render(React.createElement(App));
  await sleep(200);
  nav('#/dealer/dashboard');
  check('dealer dashboard renders for a dealer', await until(() => text().includes('Place a bid')));
  const openBid = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Place a bid');
  openBid.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('dealer bid form opens', await until(() => !!document.querySelector('form input[placeholder*="SX(O)"]')));
  const bidForm = () => document.querySelector('form');
  const variantIn = () => bidForm().querySelector('input[placeholder*="SX(O)"]');
  const priceIn = () => bidForm().querySelector('input[placeholder*="1639000"]');
  const bidBtn = () => [...bidForm().querySelectorAll('button')].find((b) => b.type === 'submit');
  setVal(variantIn(), 'SX Diesel MT');
  setVal(priceIn(), 'abc');
  bidBtn().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('dealer bid with a non-numeric price is rejected', await until(() => /on-road price in rupees/i.test(text())) && !!bidForm());
  setVal(priceIn(), '5');
  bidBtn().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('dealer bid with an implausible price is rejected', await until(() => /between \u20b930,000 and \u20b910 crore/i.test(text())) && !!bidForm());
  setVal(priceIn(), '1639000');
  bidBtn().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  check('valid dealer bid is accepted', await until(() => /placed 1 bid/i.test(text())));
  dealerRoot.unmount();

  const real = errors.filter((e) => !/fetch|network|Failed to fetch/i.test(e));
  if (real.length) throw new Error('runtime errors: ' + real.join(' | '));
  return results;
}
