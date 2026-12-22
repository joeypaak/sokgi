/**
 * Pressing harder on a Mac trackpad looks up the word under the cursor. In a
 * web page that works on every text, so also on the words on buttons. Mac apps
 * only do it in text that you read or write, so here it is the same.
 *
 * WebKit sends this event right before it looks for a word. Cancelling it only
 * stops that; the click itself still arrives.
 */
const READABLE = '.transcript-text, textarea, input';

export function limitLookUp() {
  window.addEventListener('webkitmouseforcewillbegin', (e) => {
    if (!(e.target instanceof Element && e.target.closest(READABLE))) e.preventDefault();
  });
}
