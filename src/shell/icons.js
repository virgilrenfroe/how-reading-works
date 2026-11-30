export const ICONS = {
  speaker: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M4 12h6l8-7v22l-8-7H4z"/><path d="M22 10c2 1.6 3 3.6 3 6s-1 4.4-3 6l-1.6-1.8c1.4-1.2 2.1-2.6 2.1-4.2s-.7-3-2.1-4.2z"/><path d="M25.6 6c3.2 2.6 4.8 6 4.8 10s-1.6 7.4-4.8 10l-1.5-1.9c2.6-2.2 3.8-4.9 3.8-8.1s-1.2-5.9-3.8-8.1z"/></svg>',
  home: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 4 3 15h4v13h7v-8h4v8h7V15h4z"/></svg>',
  hand: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M13 3a2 2 0 0 1 2 2v10h1V7a2 2 0 1 1 4 0v8h1V9a2 2 0 1 1 4 0v11c0 5-3.6 9-8.6 9-3 0-5-1.2-6.8-3.6L5 19.6a2 2 0 0 1 3-2.6l3 3V5a2 2 0 0 1 2-2z"/></svg>',
  next: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M11 4 9 6.2 18.6 16 9 25.8 11 28l12-12z"/></svg>',
  again: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 5a11 11 0 1 0 10.4 14.6l-2.8-1A8 8 0 1 1 16 8a8 8 0 0 1 5.6 2.3L18 14h9V5l-3.2 3.2A11 11 0 0 0 16 5z"/></svg>',
};
export function iconButton({ icon, label, className = 'round-btn', id }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  if (id) b.id = id;
  b.setAttribute('aria-label', label);
  b.innerHTML = ICONS[icon];
  return b;
}
