/**
 * Browsers may end a line after any Korean letter, even inside a word. Text
 * for which this is true gets the class `whole-words` (app.css), so its lines
 * end between words. Chinese and Japanese have no spaces between words, so
 * for them the browser's way is the right one.
 */
export const hasKorean = (text: string) => /\p{Script=Hangul}/u.test(text);
