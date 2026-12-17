import './PersonAvatar.scss';

const HUES = 6;

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export function initialsOf(name = '') {
  return name.trim().split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';
}

/**
 * Initials avatar with a stable tint per person (the colour follows the person, never
 * their position in a list). `state` adds a status ring: present | draft | none.
 */
export default function PersonAvatar({ name, id, size = 40, state, className = '' }) {
  const tone = hash(id || name) % HUES;
  const cls = ['person-avatar', `person-avatar--t${tone}`, state && `person-avatar--${state}`, className].filter(Boolean).join(' ');
  return (
    <span className={cls} style={{ '--avatar-size': `${size}px` }} aria-hidden>
      {initialsOf(name)}
    </span>
  );
}
