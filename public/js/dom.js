export const $ = (id) => document.getElementById(id);

// textContent means pasted text is never run as HTML.
export function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function button(text, onClick, className) {
  const element = make('button', text, className);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

let timer;
export function toast(message) {
  $('toast').textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => { $('toast').textContent = ''; }, 2200);
}

export async function copy(text, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast('Could not copy. Select the text and copy it yourself.');
  }
}
