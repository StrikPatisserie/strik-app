'use client';
import { useState } from 'react';
import { editConfig, orderInput } from '../../oliebollenshop/edits';
import { money, pricedLines, SHOPS, pickupDateOf, pickupDateLabel, pickupDates, slotsForDate, type Order, type OrderInput, type OrderLine, type ShopConfig } from '../../oliebollenshop/model';
import QuantityPicker from '../../oliebollenshop/QuantityPicker';
import styles from './desk.module.css';
import shopStyles from '../../oliebollenshop/shop.module.css';

export default function EditOrderForm({ order, config, stores, disabled, onSave }: { order: Order & { store: string }; config: ShopConfig; stores: string[]; disabled: boolean; onSave: (input: OrderInput, store: string, notify: boolean) => void }) {
  const [input, setInput] = useState(() => orderInput(order));
  const [store, setStore] = useState(order.store);
  const [notify, setNotify] = useState('');
  const pickupDate = pickupDateOf(input, config.year);
  const originalDate = pickupDateOf(order, config.year);
  const availableSlots = (date: string) => slotsForDate(date, date === originalDate ? [order.slot] : []);
  const pricing = editConfig(order, config);
  let lines: OrderLine[] = [], priceError = '';
  try { lines = pricedLines(input, pricing); }
  catch (error) { priceError = error instanceof Error ? error.message : 'Controleer de gekozen producten.'; }
  const total = lines.reduce((n, l) => n + l.paidQuantity * l.priceCents, 0);
  const free = lines.reduce((n, l) => n + l.freeQuantity, 0);
  return <form className={styles.editForm} onSubmit={event => { event.preventDefault(); if (!disabled && notify) onSave(input, store, notify === 'yes'); }}>
    <p>{order.number} · {order.source === 'online' ? 'Online besteld' : 'In de winkel besteld'}</p>
    <fieldset disabled={disabled}>
      <label className={shopStyles.field}>Afhaalwinkel<select value={store} disabled={stores.length === 1} onChange={e => setStore(e.target.value)}>{SHOPS.filter(s => stores.includes(s.id)).map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
      <p className={styles.small}>Vul de betaalde aantallen in. De gratis oliebollen tellen we automatisch erbij op.</p>
      <QuantityPicker products={pricing.products} quantities={input.quantities} disabled={disabled} onChange={quantities => setInput({ ...input, quantities })} />
      {free > 0 && <label className={shopStyles.field}>{free} gratis · welke soort?<select value={input.bonusProductId} onChange={e => setInput({ ...input, bonusProductId: e.target.value })}>{pricing.products.filter(p => p.active && ['naturel', 'rozijnen'].includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <div className={styles.editFields}>
        <label className={shopStyles.field}>Naam<input required maxLength={120} value={input.name} onChange={e => setInput({ ...input, name: e.target.value })} /></label>
        <label className={shopStyles.field}>Telefoon<input type="tel" required maxLength={40} value={input.phone} onChange={e => setInput({ ...input, phone: e.target.value })} /></label>
        <label className={shopStyles.field}>E-mail{order.source === 'winkel' ? ' (optioneel)' : ''}<input type="email" required={order.source === 'online' || notify === 'yes'} maxLength={254} value={input.email} onChange={e => setInput({ ...input, email: e.target.value })} /></label>
        <label className={shopStyles.field}>Afhaaldag<select value={pickupDate} onChange={e => {
          const date = e.target.value;
          setInput({ ...input, pickupDate: date, slot: availableSlots(date).some(s => s.id === input.slot) ? input.slot : '' });
        }}>{pickupDates(config.year).map(date => <option key={date} value={date}>{pickupDateLabel(date)}</option>)}</select></label>
        <label className={shopStyles.field}>Afhaaltijdvak<select required value={input.slot} onChange={e => setInput({ ...input, slot: e.target.value })}><option value="">Kies je tijdvak</option>{availableSlots(pickupDate).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      <div className={styles.editSummary}>{lines.map(l => <span key={l.productId}>{l.quantity} × {l.name}{l.freeQuantity > 0 && ` (incl. ${l.freeQuantity} gratis)`}</span>)}<strong>{order.payByInvoice ? 'Op factuur' : 'Te betalen bij afhalen'} · {money(total)}</strong></div>
      {priceError && <p className={shopStyles.error} role="alert">{priceError}</p>}
      <fieldset className={styles.mailChoice}><legend>Klant een wijzigingsmail sturen?</legend>
        <label><input type="radio" name="notify-change" required value="yes" checked={notify === 'yes'} onChange={() => setNotify('yes')} /> Ja, stuur het nieuwe overzicht</label>
        <label><input type="radio" name="notify-change" required value="no" checked={notify === 'no'} onChange={() => setNotify('no')} /> Nee, alleen de bestelling aanpassen</label>
      </fieldset>
      <button type="submit" disabled={disabled || !notify || !total} className={shopStyles.primary}>Wijzigingen opslaan</button>
    </fieldset>
  </form>;
}
