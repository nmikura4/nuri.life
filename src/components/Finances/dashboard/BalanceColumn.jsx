import { ArrowUpRight, ArrowDownRight, Wallet, CreditCard, Banknote } from 'lucide-react';
import GlassCard from '../../UI/GlassCard';
import TransactionsToolbar from '../TransactionsToolbar';
import { tr } from '../../../i18n';

// Остаток на карте или наличными; по нажатию открывается окно начальных остатков
const BalanceBadge = ({ Icon, label, amount, onClick }) => (
  <div 
    onClick={onClick}
    style={{ 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'space-between',
      gap: '12px', 
      background: 'var(--item-bg)', 
      padding: '5px 12px', 
      borderRadius: '12px', 
      boxShadow: 'var(--shadow-inner)',
      cursor: 'pointer',
      width: '100%',
      boxSizing: 'border-box',
      transition: 'background 0.2s ease'
    }}
    title={tr('Click to set initial balance for card and cash')}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Icon size={15} color="var(--text-main)" style={{ flexShrink: 0 }} />
      <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
        {label}
      </span>
    </div>
    <div style={{ textAlign: 'right' }}>
      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', display: 'block', lineHeight: 1.2 }}>
        {amount}
      </span>
    </div>
  </div>
);

// Доход или расход за месяц
const TotalCard = ({ Icon, iconColor, iconBg, label, amount, isSmallScreen }) => (
  <GlassCard style={{ padding: isSmallScreen ? '14px 16px' : '20px' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
      <div style={{ background: iconBg, padding: '8px', borderRadius: '50%' }}>
        <Icon size={20} color={iconColor} />
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: '13px', fontWeight: 600 }}>{label}</p>
    </div>
    <h3 style={{ fontSize: isSmallScreen ? '20px' : '24px', fontWeight: 700 }}>{amount}</h3>
  </GlassCard>
);

/** Левая колонка финансов: общий остаток, карта и наличные, доход и расход за месяц, панель операций. */
const BalanceColumn = ({ stats, formatMoney, isSmallScreen, onOpenInitialBalance }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: '100%' }}>
    <GlassCard style={{ padding: isSmallScreen ? '18px 16px' : '22px', display: 'flex', alignItems: 'center', gap: isSmallScreen ? '12px' : '18px', flexWrap: 'wrap' }}>
      <div style={{ background: 'var(--accent-cream)', padding: isSmallScreen ? '12px' : '14px', borderRadius: '50%', boxShadow: 'var(--shadow-inner)', flexShrink: 0 }}>
        <Wallet size={isSmallScreen ? 22 : 26} color="var(--text-main)" />
      </div>

      <div style={{ minWidth: 0 }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', marginBottom: '2px' }}>{tr('Net Balance')}</p>
        <h2 style={{ fontSize: isSmallScreen ? '22px' : '28px', fontWeight: 700, color: 'var(--text-main)', wordBreak: 'break-word', lineHeight: 1.2, margin: 0 }}>
          {formatMoney(stats.balance)}
        </h2>
      </div>

      {/* Остатки карты и наличных — столбиком */}
      <div style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '6px', 
        marginLeft: isSmallScreen ? '0' : 'auto',
        alignItems: isSmallScreen ? 'stretch' : 'flex-end',
        minWidth: isSmallScreen ? '100%' : '175px'
      }}>
        <BalanceBadge Icon={CreditCard} label={tr('Card')} amount={formatMoney(stats.cardBalance)} onClick={onOpenInitialBalance} />
        <BalanceBadge Icon={Banknote} label={tr('Cash')} amount={formatMoney(stats.cashBalance)} onClick={onOpenInitialBalance} />
      </div>
    </GlassCard>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '20px' }}>
      <TotalCard Icon={ArrowUpRight} iconColor="var(--accent-blue)" iconBg="rgba(110, 129, 154, 0.15)" label={tr('INCOME')} amount={formatMoney(stats.income)} isSmallScreen={isSmallScreen} />
      <TotalCard Icon={ArrowDownRight} iconColor="var(--accent-coral)" iconBg="rgba(156, 124, 94, 0.15)" label={tr('EXPENSES')} amount={formatMoney(stats.expense)} isSmallScreen={isSmallScreen} />
    </div>

    <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'flex-end', paddingTop: '10px' }}>
      <TransactionsToolbar />
    </div>
  </div>
);

export default BalanceColumn;
