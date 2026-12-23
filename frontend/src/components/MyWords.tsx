import { useState } from 'react';
import { ArrowDown, ArrowRight, Globe, Pencil, SpellCheck, Trash2 } from 'lucide-react';
import { takesWords, type ModelInfo, type Session } from '../domain/session';
import { splitList, type Word } from '../domain/words';
import type { Words } from '../hooks/useWords';
import { t } from '../i18n';
import { Toggle } from './ui/Toggle';
import { Tooltip } from './ui/Tooltip';

interface MyWordsProps {
  session: Session;
  models: ModelInfo[];
  words: Words;
}

/** The names and terms that Sokgi should spell right, in the right sidebar. */
export function MyWords({ session, models, words }: MyWordsProps) {
  const { list } = words;
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const canHint = takesWords(session.model, models);

  const add = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const existing = list.find((w) => w.text === text);
    const word = existing ?? (await words.save({ id: '', sessionId: session.id, text, heardAs: [] }));
    // Without hints, a word alone does nothing. So ask how it is misheard.
    if (word && (existing || !canHint)) setOpenId(word.id);
  };

  return (
    <div>
      <h3 className="inspector-section-title">{t('My words')}</h3>
      {!canHint ? (
        <p className="words-hint">
          {t('This model can’t use the list. Add how a word is misheard, and Sokgi corrects it.')}
        </p>
      ) : (
        list.length === 0 && (
          <p className="words-hint">{t('Add names and terms, and Sokgi tries to spell them right.')}</p>
        )
      )}

      {list.length > 0 && (
        <div className="words-list">
          {list.map((word) =>
            word.id === openId ? (
              <WordCard
                key={word.id}
                word={word}
                sessionId={session.id}
                onSave={(to) => void words.save(to)}
                onRemove={() => words.remove(word)}
                onDone={() => setOpenId(null)}
              />
            ) : (
              <div key={word.id} className="words-row">
                <button type="button" className="words-row-text" onClick={() => setOpenId(word.id)}>
                  {word.heardAs.length > 0 && (
                    <>
                      <span className="words-row-heard">{word.heardAs.join(', ')}</span>
                      <ArrowRight size={12} strokeWidth={1.8} aria-hidden="true" />
                    </>
                  )}
                  <span className="words-row-right">{word.text}</span>
                </button>
                <div className="words-row-actions">
                  <Tooltip label={t('Edit')}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('Edit')}
                      onClick={() => setOpenId(word.id)}
                    >
                      <Pencil size={13} strokeWidth={1.7} />
                    </button>
                  </Tooltip>
                  <Tooltip label={t('Delete')}>
                    <button
                      type="button"
                      className="icon-btn popover-item--danger"
                      aria-label={t('Delete')}
                      onClick={() => words.remove(word)}
                    >
                      <Trash2 size={13} strokeWidth={1.7} />
                    </button>
                  </Tooltip>
                </div>
                {word.sessionId === null && (
                  <Tooltip label={t('In all sessions')}>
                    <Globe size={13} strokeWidth={1.7} aria-label={t('In all sessions')} />
                  </Tooltip>
                )}
              </div>
            ),
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          className="popover-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('Add a word…')}
          aria-label={t('Add a word…')}
        />
      </form>

      {session.segments.length > 0 && list.some((w) => w.heardAs.length > 0) && (
        <button type="button" className="primary-btn words-correct" onClick={words.correct}>
          <SpellCheck size={14} strokeWidth={1.7} />
          <span>{t('Correct this session')}</span>
        </button>
      )}
    </div>
  );
}

interface WordCardProps {
  word: Word;
  sessionId: string;
  onSave: (word: Word) => void;
  onRemove: () => void;
  onDone: () => void;
}

/**
 * Changes one word. It saves when a field is left, not at every letter: during a
 * recording, half a word would already replace things.
 */
function WordCard({ word, sessionId, onSave, onRemove, onDone }: WordCardProps) {
  const [text, setText] = useState(word.text);
  const [heardAs, setHeardAs] = useState(word.heardAs.join(', '));
  const wrong = splitList(heardAs);
  const short = wrong.find((w) => [...w].length === 1);

  const save = () => {
    const to = { ...word, text: text.trim() || word.text, heardAs: wrong };
    setText(to.text);
    if (to.text !== word.text || wrong.join() !== word.heardAs.join()) onSave(to);
  };

  return (
    <form
      className="words-card"
      onSubmit={(e) => {
        e.preventDefault();
        save();
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.stopPropagation();
          onDone();
        }
      }}
    >
      <label>
        <span className="words-card-label">{t('Heard as')}</span>
        <input
          className="popover-input"
          value={heardAs}
          onChange={(e) => setHeardAs(e.target.value)}
          onBlur={save}
          placeholder={t('Wrong spellings, with commas')}
          autoFocus
        />
      </label>
      {short && (
        <p className="words-hint">{t('“{word}” is very short. It may also replace other words.', { word: short })}</p>
      )}
      <ArrowDown className="words-card-arrow" size={14} strokeWidth={1.8} aria-hidden="true" />
      <input
        className="popover-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        aria-label={t('Word')}
      />
      <div className="words-card-row">
        <span>{t('Use in all sessions')}</span>
        <Toggle
          checked={word.sessionId === null}
          onChange={(all) => onSave({ ...word, sessionId: all ? null : sessionId })}
          label={t('Use in all sessions')}
        />
      </div>
      <div className="words-card-row">
        <button type="button" className="dock-pill-btn popover-item--danger" onClick={onRemove}>
          {t('Remove')}
        </button>
        <button type="submit" className="dock-pill-btn words-done">
          {t('Done')}
        </button>
      </div>
    </form>
  );
}
