// The requirement tree: built from the sections that are on the page right now.
import { $, make, button } from './dom.js';

const closed = new Set(); // parents the user has folded
let links = [];
let pinned = false; // keeps a clicked entry highlighted until the user scrolls
let arrived = false; // true once the jump's own scrolling has stopped
let settle;
const whenStill = () => { clearTimeout(settle); settle = setTimeout(() => { arrived = true; }, 250); };

const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

function highlight(id) {
  for (const link of links) link.button.setAttribute('aria-current', String(link.id === id));
}

export function jump(id) {
  const target = $(id);
  if (!target) return;
  for (let el = target; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
  $('tree').classList.remove('open');
  $('tree-toggle').setAttribute('aria-expanded', 'false');
  pinned = true;
  arrived = false;
  whenStill();
  highlight(id);
  (target.tagName === 'DETAILS' ? target.querySelector('summary') : target).focus({ preventScroll: true });
  target.scrollIntoView({ behavior: smooth(), block: 'start' });
}

function follow() {
  if (pinned || !links.length) return;
  let current = links[0].id;
  for (const link of links) {
    const el = $(link.id);
    if (el?.offsetParent && el.getBoundingClientRect().top <= 140) current = link.id;
  }
  highlight(current);
}

// nodes: [{ id, label, children: [{ id, label }] }]
export function buildTree(nodes) {
  links = [];
  const entry = (node, parent) => {
    const li = make('li');
    const kids = node.children?.length ? node.children : null;
    const control = button(node.label, () => {
      if (kids) {
        const open = control.getAttribute('aria-expanded') !== 'true';
        control.setAttribute('aria-expanded', String(open));
        li.querySelector('ul').hidden = !open;
        control.querySelector('.chev').textContent = open ? '▾' : '▸';
        open ? closed.delete(node.id) : closed.add(node.id);
        if (!open) return;
      }
      // On a phone the panel stays open while a parent shows its children.
      const wasOpen = $('tree').classList.contains('open');
      jump(node.id);
      if (kids && wasOpen) $('tree').classList.add('open');
    }, 'node');
    links.push({ id: node.id, button: control });
    li.append(control);
    if (kids) {
      const open = !closed.has(node.id);
      control.setAttribute('aria-expanded', String(open));
      control.append(make('span', open ? '▾' : '▸', 'chev'));
      const list = make('ul');
      list.hidden = !open;
      list.append(...kids.map((kid) => entry(kid, node)));
      li.append(list);
    }
    return li;
  };
  $('tree-list').replaceChildren(...nodes.map((node) => entry(node)));
  follow();
}

export function startTree() {
  $('tree-toggle').addEventListener('click', () => {
    const open = $('tree').classList.toggle('open');
    $('tree-toggle').setAttribute('aria-expanded', String(open));
  });
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(type, (event) => { if (!event.target.closest?.('#tree')) pinned = false; }, { passive: true });
  }
  addEventListener('scroll', () => {
    if (arrived) pinned = false;
    else if (pinned) whenStill();
    requestAnimationFrame(follow);
  }, { passive: true });
  addEventListener('keydown', (event) => { if (event.key === 'Escape') $('tree').classList.remove('open'); });
  $('to-top').addEventListener('click', () => jump('input'));
  for (const [id, open] of [['expand-all', true], ['collapse-all', false]]) {
    $(id).addEventListener('click', () => {
      document.querySelectorAll('#results details:not(#message-editor, #brief-editor)').forEach((d) => { d.open = open; });
    });
  }
}
