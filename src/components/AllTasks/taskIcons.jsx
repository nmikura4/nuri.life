/**
 * Projects (№913 Veyvo): эмодзи из ЗАДАЧИ.md (в начале названия задачи и раздела, в «Кто») показываем линейными
 * иконками lucide, как на вкладке «Mine». Данные не меняются: в форме правки текст остаётся с эмодзи.
 */
import {
  Accessibility, Ambulance, Dot, AppWindow, ArrowUpToLine, Banknote, Bell, Bot, Bug, Building2, Calculator, Calendar,
  CalendarDays, Camera, ChartColumn, CircleCheck, CircleHelp, ClipboardList, Clock, Compass, Contact, Contrast,
  CreditCard, Database, Droplet, Dumbbell, Earth, Eraser, Factory, FileText, Film, Flag, Flame, FlaskConical, FolderTree,
  Gift, Globe, Hash, Handshake, House, Image, Inbox, KeyRound, Lightbulb, Link, Lock, LockKeyhole, Mail, Mailbox,
  MessageCircle, MessagesSquare, Mic, Monitor, Moon, MousePointer, NotebookPen, Package, Palette, Paperclip, PenLine,
  Pencil, Phone, PhoneOff, Plug, Plus, Printer, Puzzle, Receipt, Repeat, RefreshCw, Rocket, Ruler, Satellite, Save, Scale,
  ScanSearch, Scissors, Search, Shield, ShoppingBag, ShoppingCart, Signal, Siren, SlidersHorizontal, Smartphone,
  Snowflake, Sparkles, Square, Star, Tag, Target, Ticket, TrafficCone, Trash2, TrendingUp, TriangleAlert, Type, User,
  Users, VolumeX, Wallet, Wrench, Zap,
} from 'lucide-react';
import { splitEmoji } from '../../utils/taskEmoji';
import { fileWord } from '../../utils/allTasks';

const ICONS = {
  '🤖': Bot, '⚡': Zap, '📱': Smartphone, '💰': Wallet, '🎨': Palette, '💬': MessageCircle, '🛡': Shield, '🔐': LockKeyhole,
  '📊': ChartColumn, '📅': Calendar, '🧪': FlaskConical, '🌐': Globe, '🗓': CalendarDays, '💸': Banknote, '🔎': Search,
  '🔍': Search, '💳': CreditCard, '🐞': Bug, '📦': Package, '🚀': Rocket, '🔤': Type, '🧾': Receipt, '🔁': Repeat,
  '🎫': Ticket, '📞': Phone, '🔔': Bell, '🔄': RefreshCw, '🚨': Siren, '🌙': Moon, '📸': Camera, '✉': Mail, '🏢': Building2,
  '📏': Ruler, '📐': Ruler, '🎁': Gift, '🧭': Compass, '🔢': Hash, '👥': Users, '🔒': Lock, '🪟': AppWindow, '🗂': FolderTree,
  '🔗': Link, '🗄': Database, '🔑': KeyRound, '👤': User, '📝': NotebookPen, '🏷': Tag, '⭐': Star, '🗣': MessagesSquare,
  '🏁': Flag, '🛰': Satellite, '🗑': Trash2, '💇': Scissors, '🎙': Mic, '🎯': Target, '🛒': ShoppingCart, '🛍': ShoppingBag,
  '📄': FileText, '🛠': Wrench, '💡': Lightbulb, '🌍': Earth, '🧩': Puzzle, '🖼': Image, '🧹': Eraser, '➕': Plus,
  '❓': CircleHelp, '🕘': Clock, '🕐': Clock, '🎞': Film, '🏠': House, '🤝': Handshake, '🕵': ScanSearch, '📋': ClipboardList,
  '🚦': TrafficCone, '📎': Paperclip, '♿': Accessibility, '⚖': Scale, '🖥': Monitor, '🧊': Snowflake, '🎚': SlidersHorizontal,
  '🎛': SlidersHorizontal, '🏭': Factory, '⚠': TriangleAlert, '✏': Pencil, '✍': PenLine, '✅': CircleCheck, '📥': Inbox,
  '💧': Droplet, '💅': Sparkles, '🔝': ArrowUpToLine, '💾': Save, '🟥': Square, '🔥': Flame, '📮': Mailbox, '🌗': Contrast,
  '📇': Contact, '🙊': VolumeX, '🔇': VolumeX, '🏋': Dumbbell, '🔌': Plug, '🖨': Printer, '📵': PhoneOff, '📈': TrendingUp,
  '📶': Signal, '🖱': MousePointer, '🚑': Ambulance, '🧮': Calculator,
};

const base = (emoji) => emoji.replace(/[️‍].*$/u, '').replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '');

/** Иконка lucide для эмодзи; неизвестный эмодзи — точка того же размера, чтобы названия стояли ровно */
export const TitleIcon = ({ emoji, size = 15 }) => {
  if (!emoji) return null;
  const Icon = ICONS[base(emoji)] || Dot;
  return <Icon size={size} className="at-ti" aria-hidden="true" />;
};

/** Название с иконкой вместо эмодзи в начале */
export const IconText = ({ value, size }) => {
  const { emoji, text } = splitEmoji(value);
  return <>{emoji && <TitleIcon emoji={emoji} size={size} />}{text}</>;
};

const PRIORITY_TONE = { '🔴': 'high', '🟡': 'mid', '🟢': 'low' };

/** Заголовок раздела: 🔴/🟡/🟢 — точка как на «Mine», ✅ — галочка, остальное — иконка */
export const SectionTitle = ({ title }) => {
  const { emoji, text } = splitEmoji(title);
  const tone = PRIORITY_TONE[emoji];
  if (tone) return <><span className={`tb-dot tb-dot-${tone}`} aria-hidden="true" />{fileWord(text)}</>;
  if (emoji === '✅') return <><CircleCheck size={16} className="tb-ic tb-ic-done" aria-hidden="true" />{fileWord(text)}</>;
  return <>{emoji && <TitleIcon emoji={emoji} size={16} />}{fileWord(text)}</>;
};

const WHO_ICONS = { claude: Bot, both: Handshake, you: User };

/** «Кто»: иконка и подпись */
export const WhoCell = ({ who, label }) => {
  const Icon = WHO_ICONS[who];
  return <span className={`at-whov at-who-${who}`}>{Icon && <Icon size={14} aria-hidden="true" />}{label}</span>;
};
