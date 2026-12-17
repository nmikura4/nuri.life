import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { UserPlus } from 'lucide-react';
import { db } from '../../firebase';
import CustomSelect from '../UI/CustomSelect';
import { useAlert } from '../../hooks/useAlert';
import { useConfirm } from '../../hooks/useConfirm';
import { SECTIONS, cleanAccess } from '../../utils/access';
import { tr, trMark, trOptions } from '../../i18n';

const SECTION_NAMES = { tasks: trMark('Tasks and calendar'), notes: trMark('Notes'), finances: trMark('Finances'), habits: trMark('Habits') };
const LEVELS = [
  { value: '', label: trMark('Closed##access') },
  { value: 'view', label: trMark('Can view') },
  { value: 'edit', label: trMark('Can edit') },
];
const CARD = { background: 'var(--item-bg)', padding: 'clamp(16px, 2.5vw, 24px)', borderRadius: '24px', boxShadow: 'var(--shadow-soft)' };
const MUTED = { fontSize: '13px', color: 'var(--text-muted)', margin: 0 };

const AccessPicker = ({ access, onChange }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '12px' }}>
    {SECTIONS.map(section => (
      <div key={section} role="group" aria-label={tr(SECTION_NAMES[section])}>
        <span style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>{tr(SECTION_NAMES[section])}</span>
        <CustomSelect value={access[section] || ''} options={trOptions(LEVELS)} onChange={(level) => onChange(cleanAccess({ ...access, [section]: level }))} />
      </div>
    ))}
  </div>
);

/**
 * «Люди» (N75): шеф приглашает человека и решает, какие разделы ему открыты.
 * Аккаунт создаёт служба на компьютере шефа (guests/nuri-guests.py) по просьбе из users/{uid}/guestRequests:
 * регистрация на сайте закрыта. Доступ меняется и закрывается прямо здесь, в guests/{uid человека}.
 */
const PeopleSettings = ({ user }) => {
  const showAlert = useAlert();
  const confirm = useConfirm();
  const [guests, setGuests] = useState([]);
  const [requests, setRequests] = useState([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [access, setAccess] = useState({});
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    const load = (ref, set) => onSnapshot(ref, (snap) => set(snap.docs.map(d => ({ ...d.data(), id: d.id }))), (e) => console.error('Error loading people:', e));
    const unsubGuests = load(collection(db, 'guests'), setGuests);
    const unsubRequests = load(collection(db, 'users', user.uid, 'guestRequests'), setRequests);
    return () => { unsubGuests(); unsubRequests(); };
  }, [user.uid]);

  const attempt = async (action) => {
    try {
      await action();
      return true;
    } catch (e) {
      console.error('People settings:', e);
      showAlert(tr('Not saved: ') + e.message);
      return false;
    }
  };

  const ask = (data) => addDoc(collection(db, 'users', user.uid, 'guestRequests'), { ...data, status: 'new', createdAt: serverTimestamp() });

  const invite = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (Object.keys(access).length === 0) { showAlert(tr('Open at least one section.')); return; }
    setSending(true);
    const ok = await attempt(async () => {
      // с этой отметкой программа держит для приглашённых копию нужных списков (useUserData)
      await setDoc(doc(db, 'users', user.uid, 'settings', 'global'), { sharing: true }, { merge: true });
      await ask({ type: 'invite', email: email.trim().toLowerCase(), name: name.trim(), access });
    });
    setSending(false);
    if (ok) { setEmail(''); setName(''); setAccess({}); }
  };

  const changeAccess = (guest, next) => {
    if (Object.keys(next).length === 0) { showAlert(tr('At least one section must stay open. To close everything, press “Close access”.')); return; }
    attempt(() => updateDoc(doc(db, 'guests', guest.id), { access: next }));
  };

  const close = async (guest) => {
    if (await confirm(tr('Close access for {name}? They will no longer see your data.', { name: guest.name || guest.email }))) {
      await attempt(() => deleteDoc(doc(db, 'guests', guest.id)));
    }
  };

  const copy = async (request) => {
    if (await attempt(() => navigator.clipboard.writeText(request.link))) setCopied(request.id);
  };

  const dismiss = (request) => attempt(() => deleteDoc(doc(db, 'users', user.uid, 'guestRequests', request.id)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <form onSubmit={invite} style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>{tr('Invite a person')}</h2>
        <p style={MUTED}>{tr('The person sees your data in the sections you open. They cannot delete anything.')}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '12px' }}>
          <input type="email" required maxLength={200} className="neu-input" placeholder={tr('Email')} aria-label={tr('Email')} value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="text" maxLength={100} className="neu-input" placeholder={tr('Name')} aria-label={tr('Name')} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <AccessPicker access={access} onChange={setAccess} />
        <button type="submit" className="pill-btn primary" disabled={sending} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <UserPlus size={16} /> {tr('Invite')}
        </button>
      </form>

      {requests.map(request => (
        <div key={request.id} role="status" style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <strong>{request.name || request.email}</strong>
          {request.status === 'done' && (
            <>
              <p style={MUTED}>{tr('Send this link to the person: it sets their password. The link works once and not for long.')}</p>
              <input readOnly className="neu-input" aria-label={tr('Link')} value={request.link || ''} onFocus={(e) => e.target.select()} />
            </>
          )}
          {request.status === 'error' && <p style={{ ...MUTED, color: 'var(--text-coral)' }}>{request.message}</p>}
          {request.status === 'new' && <p style={MUTED}>{tr('Waiting for your computer: it creates the account. It must be turned on.')}</p>}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {request.status === 'done' && <button type="button" className="pill-btn primary" onClick={() => copy(request)}>{copied === request.id ? tr('Copied') : tr('Copy link')}</button>}
            <button type="button" className="pill-btn" onClick={() => dismiss(request)}>{request.status === 'new' ? tr('Cancel') : tr('Hide')}</button>
          </div>
        </div>
      ))}

      {guests.map(guest => (
        <div key={guest.id} style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <h3 style={{ fontSize: '17px', fontWeight: 600, margin: 0 }}>{guest.name || guest.email}</h3>
            {guest.name && <p style={MUTED}>{guest.email}</p>}
          </div>
          <AccessPicker access={cleanAccess(guest.access)} onChange={(next) => changeAccess(guest, next)} />
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" className="pill-btn" onClick={() => attempt(() => ask({ type: 'link', email: guest.email, name: guest.name || '' }))}>{tr('New password link')}</button>
            <button type="button" className="pill-btn danger" onClick={() => close(guest)}>{tr('Close access')}</button>
          </div>
        </div>
      ))}
      {guests.length === 0 && requests.length === 0 && <p style={MUTED}>{tr('Nobody is invited yet.')}</p>}
    </div>
  );
};

export default PeopleSettings;
