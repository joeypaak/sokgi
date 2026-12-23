import { useRef, useState, type RefObject } from 'react';
import { ArrowRight, Globe, Pencil, SpellCheck, Trash2 } from 'lucide-react';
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
  const [wrong, setWrong] = useState('');
  const [right, setRight] = useState('');
  const wrongField = useRef<HTMLInputElement>(null);
  const rightField = useRef<HTMLInputElement>(null);
  const canHint = takesWords(session.model, models);

  const add = async () => {
    const text = right.trim();
    const heardAs = splitList(wrong);
    if (!text) {
      if (heardAs.length > 0) rightField.current?.focus(); // Half done.
      return;
    }
    setWrong('');
    setRight('');
    wrongField.current?.focus(); // For the next word.
    const existing = list.find((w) => w.text === text);
    const word =
      existing && heardAs.length === 0
        ? existing
        : await words.save({
            ...(existing ?? { id: '', sessionId: session.id, text }),
            heardAs: [...new Set([...(existing?.heardAs ?? []), ...heardAs])],
          });
    if (!word) return;
    // Without hints, a word alone does nothing, so ask how it is misheard. Also
    // open a word that was there already, or that needs the warning.
    const alone = heardAs.length === 0 && (existing || !canHint);
    if (alone || tooShort(heardAs)) setOpenId(word.id);
  };

  return (
    <div>
      <h3 className="inspector-section-title">{t('My words')}</h3>
      {!canHint && (
        <p className="words-hint">
          {t('This model can’t use the list. Add how a word is misheard, and Sokgi corrects it.')}
        </p>
      )}
      {canHint && list.length === 0 && (
        <p className="words-hint">{t('Add names and terms, and Sokgi tries to spell them right.')}</p>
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
                onRemove={() => {
                  setOpenId(null);
                  words.remove(word);
                }}
                onDone={() => setOpenId(null)}
              />
            ) : (
              <WordRow
                key={word.id}
                word={word}
                onOpen={() => setOpenId(word.id)}
                onRemove={() => words.remove(word)}
              />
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
        <WordFields
          wrong={wrong}
          right={right}
          onWrong={setWrong}
          onRight={setRight}
          wrongRef={wrongField}
          rightRef={rightField}
        />
        {/* With two fields, Return only works if there is a button. */}
        <button type="submit" className="sr-only" tabIndex={-1}>
          {t('Add')}
        </button>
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

/** A spelling so short that it is probably part of other words. */
const tooShort = (heardAs: string[]) => heardAs.find((w) => [...w].length === 1);

interface WordFieldsProps {
  wrong: string;
  right: string;
  onWrong: (text: string) => void;
  onRight: (text: string) => void;
  onBlur?: () => void;
  autoFocus?: boolean;
  wrongRef?: RefObject<HTMLInputElement | null>;
  rightRef?: RefObject<HTMLInputElement | null>;
}

/** Two fields, wrong → right: for a new word, and to change one. */
function WordFields({ wrong, right, onWrong, onRight, onBlur, autoFocus, wrongRef, rightRef }: WordFieldsProps) {
  return (
    <div className="words-pair">
      <input
        ref={wrongRef}
        className="popover-input"
        value={wrong}
        onChange={(e) => onWrong(e.target.value)}
        onBlur={onBlur}
        placeholder={t('Wrong')}
        aria-label={t('Heard as')}
        autoFocus={autoFocus}
      />
      <ArrowRight size={12} strokeWidth={1.8} aria-hidden="true" />
      <input
        ref={rightRef}
        className="popover-input"
        value={right}
        onChange={(e) => onRight(e.target.value)}
        onBlur={onBlur}
        placeholder={t('Correct')}
        aria-label={t('Word')}
      />
    </div>
  );
}

interface WordRowProps {
  word: Word;
  onOpen: () => void;
  onRemove: () => void;
}

/** One word of the list: wrong → right. */
function WordRow({ word, onOpen, onRemove }: WordRowProps) {
  const heardAs = word.heardAs.join(', ');
  const right = (
    <span className="words-row-right">
      {word.sessionId === null && (
        <Tooltip label={t('In all sessions')}>
          <Globe size={12} strokeWidth={1.7} aria-label={t('In all sessions')} />
        </Tooltip>
      )}
      <span title={word.text}>{word.text}</span>
    </span>
  );

  return (
    // A click anywhere opens the word. With the keyboard, the Edit button does.
    <div className="words-row words-pair" onClick={onOpen}>
      {heardAs ? (
        <span className="words-row-heard" title={heardAs}>
          {heardAs}
        </span>
      ) : (
        right
      )}
      <div className="words-row-middle">
        {heardAs && <ArrowRight size={12} strokeWidth={1.8} aria-hidden="true" />}
        <div className="words-row-actions" onClick={(e) => e.stopPropagation()}>
          <Tooltip label={t('Edit')}>
            <button type="button" className="icon-btn" aria-label={t('Edit')} onClick={onOpen}>
              <Pencil size={13} strokeWidth={1.7} />
            </button>
          </Tooltip>
          <Tooltip label={t('Delete')}>
            <button
              type="button"
              className="icon-btn popover-item--danger"
              aria-label={t('Delete')}
              onClick={onRemove}
            >
              <Trash2 size={13} strokeWidth={1.7} />
            </button>
          </Tooltip>
        </div>
      </div>
      {heardAs && right}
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
  const short = tooShort(wrong);

  // The word as it is in the fields. An empty name doesn't count.
  const edited = { ...word, text: text.trim() || word.text, heardAs: wrong };
  const save = () => {
    setText(edited.text);
    if (edited.text !== word.text || wrong.join() !== word.heardAs.join()) onSave(edited);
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
      <WordFields
        wrong={heardAs}
        right={text}
        onWrong={setHeardAs}
        onRight={setText}
        onBlur={save}
        autoFocus
      />
      {short && (
        <p className="words-hint">{t('“{word}” is very short. It may also replace other words.', { word: short })}</p>
      )}
      <div className="words-card-row">
        <span>{t('Use in all sessions')}</span>
        <Toggle
          checked={word.sessionId === null}
          onChange={(all) => onSave({ ...edited, sessionId: all ? null : sessionId })}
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
