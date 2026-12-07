import { euros, LOCATIONS, VOUCHERS, type VoucherFields } from '../../../supabase/functions/voucher-orders/catalog';
import './voucher.css';

export function VoucherPreview({ value }: { value: VoucherFields }) {
  return (
    <figure className="gift-voucher-preview" aria-label="Преглед на подаръчния ваучер">
      <img src={import.meta.env.BASE_URL + 'voucher-assets/voucher-template.jpg'} width="1535" height="1024" alt="" />
      <span className="gift-preview-service">{VOUCHERS[value.product].name.toLocaleUpperCase('bg')}</span>
      <span className="gift-preview-quantity">×{value.quantity || 1}</span>
      <span className="gift-preview-sender">{value.sender || 'Твоето име'}</span>
      <span className="gift-preview-recipient">{value.recipient || 'Име на получателя'}</span>
      <span className="gift-preview-occasion">{value.occasion || 'Подарък за теб'}</span>
      <span className="gift-preview-message">{value.message || 'Едно време само за теб.'}</span>
    </figure>
  );
}

export function VoucherForm({ value, onChange, disabled = false }: {
  value: VoucherFields;
  onChange: (value: VoucherFields) => void;
  disabled?: boolean;
}) {
  function change<Field extends keyof VoucherFields>(field: Field, next: VoucherFields[Field]) {
    onChange({ ...value, [field]: next });
  }

  return (
    <fieldset disabled={disabled} className="gift-fields">
      <div className="gift-field-pair">
        <label>
          Масаж
          <select value={value.product} onChange={(event) => change('product', event.target.value as VoucherFields['product'])}>
            {Object.entries(VOUCHERS).map(([id, offer]) => (
              <option key={id} value={id}>{offer.name} · {offer.detail} · {euros(offer.cents)}</option>
            ))}
          </select>
        </label>
        <label>
          Брой
          <input required type="number" min={1} max={9} value={value.quantity || ''} onChange={(event) => change('quantity', Number(event.target.value))} />
        </label>
      </div>
      <div className="gift-field-pair">
        <label>
          От
          <input required maxLength={65} autoComplete="name" value={value.sender} onChange={(event) => change('sender', event.target.value)} />
        </label>
        <label>
          За
          <input required maxLength={65} value={value.recipient} onChange={(event) => change('recipient', event.target.value)} />
        </label>
      </div>
      <label>
        Поздрав <span className="gift-optional">по желание</span>
        <input placeholder="Честит рожден ден!" maxLength={60} value={value.occasion} onChange={(event) => change('occasion', event.target.value)} />
      </label>
      <label>
        Лично послание <span className="gift-optional">по желание</span>
        <textarea placeholder="Заслужаваш малко време за себе си." rows={3} maxLength={300} value={value.message} onChange={(event) => change('message', event.target.value)} />
      </label>
      <label>
        Студио
        <select value={value.location} onChange={(event) => change('location', event.target.value as VoucherFields['location'])}>
          {Object.entries(LOCATIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="gift-field-pair">
        <label>
          Твоят имейл
          <input required type="email" maxLength={254} autoComplete="email" value={value.email} onChange={(event) => change('email', event.target.value)} />
        </label>
        <label>
          Телефон за връзка
          <input required type="tel" minLength={7} maxLength={30} autoComplete="tel" value={value.phone} onChange={(event) => change('phone', event.target.value)} />
        </label>
      </div>
    </fieldset>
  );
}
