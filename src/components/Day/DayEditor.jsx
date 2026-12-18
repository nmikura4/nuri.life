import { useId, useRef, useState } from 'react';
import { Activity, Check, ChevronDown, Heart, Moon, Plus, Smile, StickyNote, Utensils, Zap } from 'lucide-react';
import { tr } from '../../i18n';
import { FEELS, MEALS, MOODS, PAINS, parseTime, sleepMinutes } from '../../utils/dayRecords';
import { useAlert } from '../../hooks/useAlert';
import GlassCard from '../UI/GlassCard';
import { toggleHabitLog } from '../Habits/toggleHabitLog';
import { Face } from './DayCalendar';
import { formatSleep, painLabel } from './dayText';
import { useDayHabits } from './useDayData';

function Row({ icon: Icon, label, children }) {
  return <div className="day-row">
    <span className="day-row-label"><Icon aria-hidden="true" />{label}</span>
    <div className="day-controls">{children}</div>
  </div>;
}

function Chip({ pressed, label, children, className = '', ...props }) {
  return <button type="button" className={'pill-btn day-chip ' + className} aria-pressed={pressed} aria-label={label} {...props}>
    {children}
  </button>;
}

function TimeField({ label, value, onSave }) {
  const [input, setInput] = useState(null);
  return <input className="neu-input day-time" aria-label={label} placeholder={label} inputMode="numeric" maxLength={5}
    value={input ?? value ?? ''} onChange={event => setInput(event.target.value)}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
    onBlur={event => {
      const time = parseTime(event.target.value);
      setInput(null);
      if (input !== null && time !== null && time !== (value || '')) onSave(time);
    }} />;
}

function PainControls({ pain, custom, onChange, onAdd }) {
  const [adding, setAdding] = useState(false);
  const addButton = useRef(null);
  const options = [...new Set([...Object.keys(PAINS), ...custom, ...pain])];
  const close = () => {
    setAdding(false);
    addButton.current.focus();
  };
  return <>
    {options.map(key => <Chip key={key} pressed={pain.includes(key)}
      onClick={() => onChange(pain.includes(key) ? pain.filter(item => item !== key) : [...pain, key])}>
      {painLabel(key)}
    </Chip>)}
    <button ref={addButton} type="button" className="pill-btn day-square" aria-label={tr('Add a pain area')}
      aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus aria-hidden="true" /></button>
    {adding && <form className="day-custom" onSubmit={event => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get('pain').trim();
      if (!value) return;
      if (!pain.includes(value) || !options.includes(value)) onAdd(value);
      close();
    }} onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <input ref={node => node?.focus()} className="neu-input" name="pain" maxLength={120} aria-label={tr('What else hurts?')} placeholder={tr('What else hurts?')} />
      <button type="submit" className="pill-btn day-square" aria-label={tr('Add')}><Check aria-hidden="true" /></button>
    </form>}
  </>;
}

function HabitControls({ uid, selected }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const showAlert = useAlert();
  const { data, failed } = useDayHabits(uid);
  const habits = data?.filter(habit => !habit.archived);
  return (
    <div className="day-row day-habits">
      <button type="button" className="day-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Activity aria-hidden="true" /><b>{tr('Habits')}</b>
        <small>{habits ? tr('{done} of {total}', { done: habits.filter(h => h.logs?.[selected]).length, total: habits.length }) : '-'}</small>
        <ChevronDown aria-hidden="true" />
      </button>
      <div id={id} className="day-controls day-habit-options" hidden={!open}>
        {habits?.map(habit => (
          <Chip key={habit.id} className="day-habit" pressed={!!habit.logs?.[selected]} onClick={async () => {
            try {
              await toggleHabitLog(uid, habit, selected);
            } catch (error) {
              showAlert(tr('The mark was not saved: ') + error.message);
            }
          }}>
            <span aria-hidden="true">{habit.logs?.[selected] && <Check />}</span>{habit.name}
          </Chip>
        ))}
        {!habits?.length && <small>{tr(failed ? 'Habits unavailable' : data ? 'No active habits' : 'Loading...')}</small>}
      </div>
    </div>
  );
}

const isMeal = (field) => field.startsWith('food.');
const isText = (field) => field === 'text';

function SaveStatus({ status }) {
  return <small className="day-save-status" role="status" data-state={status}>
    {status === 'error' ? tr('Could not save day') : status === 'saved' ? tr('Saved') : ''}
  </small>;
}

export default function DayEditor({ uid, selected, entry, remote, custom, writer }) {
  const pain = entry.pain || [];
  const update = (key, value, immediately = true) => writer.hold(selected, { [key]: value }, immediately, remote);
  const flush = () => writer.flush(selected);
  const sleep = sleepMinutes(entry);
  return (
    <div className="day-editor day-column">
      <GlassCard className="day-card day-rows">
        <Row icon={Smile} label={tr('Mood')}>
          {MOODS.map((mood, index) => <Chip key={mood} className="day-mood" pressed={entry.mood === index}
            label={tr(mood)} title={tr(mood)} onClick={() => update('mood', entry.mood === index ? null : index)}>
            <Face mood={index} />
          </Chip>)}
          {entry.mood != null && <small className="day-mood-label">{tr(MOODS[entry.mood])}</small>}
        </Row>
        <Row icon={Heart} label={tr('How you feel')}>
          {Object.entries(FEELS).map(([key, label]) => <Chip key={key} pressed={entry.feel === key}
            onClick={() => update('feel', entry.feel === key ? null : key)}>{tr(label)}</Chip>)}
        </Row>
        <Row icon={Zap} label={tr('Pain')}>
          <PainControls key={selected} pain={pain} custom={custom} onChange={value => update('pain', value)}
            onAdd={value => {
              const changes = { pain: [...new Set([...pain, value])] };
              if (!Object.hasOwn(PAINS, value)) changes.custom = [...new Set([...writer.custom(selected), value])];
              writer.hold(selected, changes, true, remote);
            }} />
        </Row>
        <Row icon={Moon} label={tr('Sleep')}>
          <TimeField key={selected + ':bed'} label={tr('Bedtime')} value={entry.bed} onSave={value => update('bed', value)} />
          <small aria-hidden="true">-</small>
          <TimeField key={selected + ':up'} label={tr('Woke up')} value={entry.up} onSave={value => update('up', value)} />
          {sleep !== null && <small>{formatSleep(sleep)}</small>}
        </Row>
        <HabitControls uid={uid} selected={selected} />
        <SaveStatus status={writer.status(selected, field => !isMeal(field) && !isText(field))} />
      </GlassCard>
      <div className="day-pair">
        <GlassCard className="day-card">
          <div className="day-card-title"><Utensils aria-hidden="true" /><h2>{tr('Food')}</h2>
            <SaveStatus status={writer.status(selected, isMeal)} />
          </div>
          <div className="day-rows">
            {Object.entries(MEALS).map(([meal, label]) => (
              <label key={meal} className="day-row day-food">
                <span>{tr(label)}</span>
                <input type="text" className="neu-input" value={entry.food?.[meal] ?? ''} placeholder="-"
                  onChange={event => update('food.' + meal, event.target.value, false)} onBlur={flush} />
              </label>
            ))}
          </div>
        </GlassCard>
        <GlassCard className="day-card day-thoughts">
          <div className="day-card-title"><StickyNote aria-hidden="true" /><h2>{tr('Thoughts')}</h2>
            <SaveStatus status={writer.status(selected, isText)} />
          </div>
          <textarea className="neu-input" aria-label={tr('Thoughts')} placeholder={tr('What stood out today?')} value={entry.text ?? ''}
            onChange={event => update('text', event.target.value, false)} onBlur={flush} />
        </GlassCard>
      </div>
    </div>
  );
}
